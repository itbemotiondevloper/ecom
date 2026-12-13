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

interface PreparedClaim {
  reference: DocumentReference<DocumentData>;
  snapshotExists: boolean;
  current: DocumentData | undefined;
  reservation: z.infer<typeof uniqueKeyWriteSchema>;
  actorId: string;
}

async function prepareClaim(transaction: Transaction, claim: UniqueKeyClaim): Promise<PreparedClaim> {
  const normalizedKey = normalizeUniqueKey(claim.namespace, claim.value);
  const ownerId = z.string().min(1).max(150).parse(claim.ownerId);
  const actorId = actorIdSchema.parse(claim.actorId);
  const reservation = uniqueKeyWriteSchema.parse({ namespace: claim.namespace, normalizedKey, ownerCollection: claim.ownerCollection, ownerId, state: "claimed", claimedBy: actorId });
  const reference = collectionRef("uniqueKeys").doc(uniqueKeyDocumentId(claim.namespace, normalizedKey));
  const snapshot = await transaction.get(reference);
  const current = snapshot.data();
  if (snapshot.exists) {
    if (current?.namespace !== claim.namespace || current?.normalizedKey !== normalizedKey) {
      throw new DatabaseConflictError("Unique key hash collision detected", "UNIQUE_KEY_CONFLICT");
    }
    if (current.state !== "released" && (current.ownerCollection !== claim.ownerCollection || current.ownerId !== ownerId)) {
      throw new DatabaseConflictError("The value is already in use", "UNIQUE_KEY_CONFLICT");
    }
  }
  return { reference, snapshotExists: snapshot.exists, current, reservation, actorId };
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

export async function createWithUniqueKeys<S extends ZodType>(transaction: Transaction, options: {
  resource: DocumentReference<DocumentData>;
  schema: S;
  input: unknown;
  claims: readonly UniqueKeyClaim[];
}) {
  if (options.claims.length === 0) throw new Error("At least one unique key claim is required");
  const input = asDocumentObject(options.schema.parse(options.input));
  if (options.claims.some((claim) => options.resource.id !== claim.ownerId)) throw new Error("Every unique key owner ID must match the resource document ID");
  if (options.claims.some((claim) => claim.actorId !== options.claims[0].actorId)) throw new Error("Unique key claims in one write must share the same actor");
  const resourceSnapshot = await transaction.get(options.resource);
  if (resourceSnapshot.exists) throw new DatabaseConflictError("The resource already exists", "ALREADY_EXISTS");

  // Read every key before writing any key; Firestore transactions reject reads after writes.
  const prepared = await Promise.all(options.claims.map((claim) => prepareClaim(transaction, claim)));
  if (new Set(prepared.map((claim) => claim.reference.path)).size !== prepared.length) throw new Error("Duplicate unique-key claims were supplied");
  for (const claim of prepared) applyClaim(transaction, claim);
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

export type UniqueKeyRelease = { claim: Omit<UniqueKeyClaim, "ownerCollection"> & { ownerCollection?: string }; disposition?: "released" | "archived" };

export async function releaseUniqueKeys(transaction: Transaction, releases: readonly UniqueKeyRelease[]) {
  if (releases.length === 0) throw new Error("At least one unique key release is required");
  const prepared = await Promise.all(releases.map(async ({ claim, disposition = "released" }) => {
    const normalizedKey = normalizeUniqueKey(claim.namespace, claim.value);
    const reference = collectionRef("uniqueKeys").doc(uniqueKeyDocumentId(claim.namespace, normalizedKey));
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists) throw new DatabaseConflictError("Unique key reservation was not found", "NOT_FOUND");
    const current = snapshot.data();
    if (current?.normalizedKey !== normalizedKey || current.ownerId !== claim.ownerId || (claim.ownerCollection && current.ownerCollection !== claim.ownerCollection)) {
      throw new DatabaseConflictError("Unique key reservation is owned by another resource", "UNIQUE_KEY_CONFLICT");
    }
    return { reference, disposition, actorId: actorIdSchema.parse(claim.actorId) };
  }));
  if (new Set(prepared.map((item) => item.reference.path)).size !== prepared.length) throw new Error("Duplicate unique-key releases were supplied");
  for (const item of prepared) transaction.update(item.reference, { state: item.disposition, updatedAt: FieldValue.serverTimestamp(), updatedBy: item.actorId });
}

export function releaseUniqueKey(transaction: Transaction, claim: Omit<UniqueKeyClaim, "ownerCollection"> & { ownerCollection?: string }, disposition: "released" | "archived" = "released") {
  return releaseUniqueKeys(transaction, [{ claim, disposition }]);
}
