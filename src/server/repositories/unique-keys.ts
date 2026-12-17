import "server-only";
import { FieldValue, type DocumentReference, type DocumentData, type Transaction } from "firebase-admin/firestore";
import { z, type ZodType } from "zod";
import { DatabaseConflictError } from "@/server/db/errors";
import { schemaVersion, actorIdSchema } from "@/server/db/schemas/common";
import { uniqueKeyWriteSchema } from "@/server/db/schemas/operations";
import { normalizeUniqueKey, uniqueKeyDocumentId, type UniqueKeyNamespace } from "@/server/db/unique-key-codec";
import { collectionRef } from "@/server/db/firestore";
import { asDocumentObject } from "@/server/db/serialization";

export interface UniqueKeyClaim {
  namespace: UniqueKeyNamespace;
  value: string;
  ownerCollection: string;
  ownerId: string;
  actorId: string;
}

export type UniqueKeyReleaseClaim = Omit<UniqueKeyClaim, "ownerCollection"> & { ownerCollection?: string };

export type UniqueKeyRelease = {
  claim: UniqueKeyReleaseClaim;
  disposition?: "released" | "archived";
  /** Ignore a missing reservation (used for legacy records created before unique keys existed). */
  ignoreMissing?: boolean;
};

interface PreparedClaim {
  reference: DocumentReference<DocumentData>;
  snapshotExists: boolean;
  current: DocumentData | undefined;
  reservation: z.infer<typeof uniqueKeyWriteSchema>;
  actorId: string;
}

interface PreparedRelease {
  reference: DocumentReference<DocumentData>;
  disposition: "released" | "archived";
  actorId: string;
}

function buildClaim(claim: UniqueKeyClaim) {
  const normalizedKey = normalizeUniqueKey(claim.namespace, claim.value);
  const ownerId = z.string().min(1).max(150).parse(claim.ownerId);
  const actorId = actorIdSchema.parse(claim.actorId);
  const reservation = uniqueKeyWriteSchema.parse({
    namespace: claim.namespace,
    normalizedKey,
    ownerCollection: claim.ownerCollection,
    ownerId,
    state: "claimed",
    claimedBy: actorId,
  });
  const reference = collectionRef("uniqueKeys").doc(uniqueKeyDocumentId(claim.namespace, normalizedKey));
  return { normalizedKey, reservation, actorId, reference };
}

function buildRelease(release: UniqueKeyRelease) {
  const normalizedKey = normalizeUniqueKey(release.claim.namespace, release.claim.value);
  const ownerId = z.string().min(1).max(150).parse(release.claim.ownerId);
  const actorId = actorIdSchema.parse(release.claim.actorId);
  const reference = collectionRef("uniqueKeys").doc(uniqueKeyDocumentId(release.claim.namespace, normalizedKey));
  return {
    normalizedKey,
    ownerId,
    actorId,
    reference,
    disposition: release.disposition ?? "released",
    ignoreMissing: Boolean(release.ignoreMissing),
    ownerCollection: release.claim.ownerCollection,
  };
}

function validateClaimSnapshot(claim: UniqueKeyClaim, built: ReturnType<typeof buildClaim>, snapshotExists: boolean, current: DocumentData | undefined): PreparedClaim {
  if (snapshotExists) {
    if (current?.namespace !== claim.namespace || current?.normalizedKey !== built.normalizedKey) {
      throw new DatabaseConflictError("Unique key hash collision detected", "UNIQUE_KEY_CONFLICT");
    }
    if (current.state !== "released" && (current.ownerCollection !== claim.ownerCollection || current.ownerId !== claim.ownerId)) {
      throw new DatabaseConflictError("The value is already in use", "UNIQUE_KEY_CONFLICT");
    }
  }
  return { reference: built.reference, snapshotExists, current, reservation: built.reservation, actorId: built.actorId };
}

function applyClaim(transaction: Transaction, prepared: PreparedClaim): void {
  if (prepared.snapshotExists && prepared.current?.state !== "released") return;
  if (prepared.snapshotExists) {
    transaction.update(prepared.reference, {
      ...prepared.reservation,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: prepared.actorId,
      deletedAt: FieldValue.delete(),
      deletedBy: FieldValue.delete(),
    });
    return;
  }
  transaction.create(prepared.reference, {
    ...prepared.reservation,
    schemaVersion,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: prepared.actorId,
    updatedBy: prepared.actorId,
  });
}

function validateReleaseSnapshot(release: ReturnType<typeof buildRelease>, snapshotExists: boolean, current: DocumentData | undefined): boolean {
  if (!snapshotExists) {
    if (release.ignoreMissing) return false;
    throw new DatabaseConflictError("Unique key reservation was not found", "NOT_FOUND");
  }
  if (current?.normalizedKey !== release.normalizedKey || current.ownerId !== release.ownerId || (release.ownerCollection && current.ownerCollection !== release.ownerCollection)) {
    throw new DatabaseConflictError("Unique key reservation is owned by another resource", "UNIQUE_KEY_CONFLICT");
  }
  return true;
}

/**
 * Reserve unique keys inside an existing transaction. All reads happen before any
 * writes, so callers may read their resources first and write resources afterwards.
 */
export async function reserveUniqueKeys(transaction: Transaction, claims: readonly UniqueKeyClaim[]): Promise<void> {
  if (claims.length === 0) throw new Error("At least one unique key claim is required");
  if (claims.some((claim) => claim.actorId !== claims[0].actorId)) throw new Error("Unique key claims in one write must share the same actor");
  const built = claims.map((claim) => ({ claim, ...buildClaim(claim) }));
  if (new Set(built.map((item) => item.reference.path)).size !== built.length) throw new Error("Duplicate unique-key claims were supplied");
  const snapshots = await Promise.all(built.map((item) => transaction.get(item.reference)));
  const prepared = built.map((item, index) => validateClaimSnapshot(item.claim, item, snapshots[index].exists, snapshots[index].data()));
  for (const claim of prepared) applyClaim(transaction, claim);
}

/**
 * Atomically release old unique keys and reserve new keys in one transaction.
 * Every read is issued before the first write. If a key is held by the same owner
 * before and after the change, only a claim is written (creating missing legacy entries).
 */
export async function replaceUniqueKeys(transaction: Transaction, options: { claims?: readonly UniqueKeyClaim[]; releases?: readonly UniqueKeyRelease[] }): Promise<void> {
  const claims = options.claims ?? [];
  const releases = options.releases ?? [];
  if (claims.length === 0 && releases.length === 0) throw new Error("At least one unique key change is required");
  const builtClaims = claims.map((claim) => ({ claim, ...buildClaim(claim) }));
  const builtReleases = releases.map((release) => ({ release, ...buildRelease(release) }));
  if (new Set(builtClaims.map((item) => item.reference.path)).size !== builtClaims.length) throw new Error("Duplicate unique-key claims were supplied");
  if (new Set(builtReleases.map((item) => item.reference.path)).size !== builtReleases.length) throw new Error("Duplicate unique-key releases were supplied");
  const claimByPath = new Map(builtClaims.map((item) => [item.reference.path, item]));
  const activeReleases = builtReleases.filter((item) => {
    const claim = claimByPath.get(item.reference.path);
    if (!claim) return true;
    const sameOwner = claim.claim.ownerId === item.ownerId && (!item.ownerCollection || claim.claim.ownerCollection === item.ownerCollection);
    if (!sameOwner) throw new Error("A unique key cannot be released and claimed by different owners in one transaction");
    return false;
  });
  const releaseSnapshots = await Promise.all(activeReleases.map((item) => transaction.get(item.reference)));
  const claimSnapshots = await Promise.all(builtClaims.map((item) => transaction.get(item.reference)));
  const preparedReleases = activeReleases.flatMap((item, index) => validateReleaseSnapshot(item, releaseSnapshots[index].exists, releaseSnapshots[index].data()) ? [{ ...item, snapshotExists: true }] : []);
  const preparedClaims = builtClaims.map((item, index) => validateClaimSnapshot(item.claim, item, claimSnapshots[index].exists, claimSnapshots[index].data()));
  for (const prepared of preparedReleases) {
    transaction.update(prepared.reference, { state: prepared.disposition, updatedAt: FieldValue.serverTimestamp(), updatedBy: prepared.actorId });
  }
  for (const prepared of preparedClaims) applyClaim(transaction, prepared);
}

export async function createWithUniqueKeys<S extends ZodType>(transaction: Transaction, options: {
  resource: DocumentReference<DocumentData>;
  schema: S;
  input: unknown;
  claims: readonly UniqueKeyClaim[];
}) {
  if (options.claims.length === 0) throw new Error("At least one unique key claim is required");
  const input = asDocumentObject(options.schema.parse(options.input));
  if (!options.claims.some((claim) => options.resource.id === claim.ownerId)) throw new Error("At least one unique key owner ID must match the resource document ID");
  if (options.claims.some((claim) => claim.actorId !== options.claims[0].actorId)) throw new Error("Unique key claims in one write must share the same actor");
  const resourceSnapshot = await transaction.get(options.resource);
  if (resourceSnapshot.exists) throw new DatabaseConflictError("The resource already exists", "ALREADY_EXISTS");

  await reserveUniqueKeys(transaction, options.claims);
  const actorId = actorIdSchema.parse(options.claims[0].actorId);
  transaction.create(options.resource, { ...input, schemaVersion, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId });
}

export function createWithUniqueKey<S extends ZodType>(transaction: Transaction, options: {
  resource: DocumentReference<DocumentData>;
  schema: S;
  input: unknown;
  claim: UniqueKeyClaim;
}) {
  return createWithUniqueKeys(transaction, { ...options, claims: [options.claim] });
}

export async function releaseUniqueKeys(transaction: Transaction, releases: readonly UniqueKeyRelease[]) {
  if (releases.length === 0) throw new Error("At least one unique key release is required");
  const built = releases.map((release) => ({ release, ...buildRelease(release) }));
  if (new Set(built.map((item) => item.reference.path)).size !== built.length) throw new Error("Duplicate unique-key releases were supplied");
  const snapshots = await Promise.all(built.map((item) => transaction.get(item.reference)));
  const prepared = built.flatMap((item, index) => validateReleaseSnapshot(item, snapshots[index].exists, snapshots[index].data()) ? [{ item, snapshot: snapshots[index] }] : []);
  for (const { item, snapshot } of prepared) {
    void snapshot;
    transaction.update(item.reference, { state: item.disposition, updatedAt: FieldValue.serverTimestamp(), updatedBy: item.actorId });
  }
}

export function releaseUniqueKey(transaction: Transaction, claim: UniqueKeyReleaseClaim, disposition: "released" | "archived" = "released", options?: { ignoreMissing?: boolean }) {
  return releaseUniqueKeys(transaction, [{ claim, disposition, ignoreMissing: options?.ignoreMissing }]);
}
