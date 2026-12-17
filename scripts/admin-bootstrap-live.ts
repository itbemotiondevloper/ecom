import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { hashPassword } from "../src/server/security/password";
import { defaultRoles, permissionKeys } from "../src/server/security/permissions";

/**
 * Live-project Super Admin bootstrap (credential-backed login, no Firebase Auth dependency).
 * Seeds system roles, role-slug uniqueness claims and one active Super Administrator with a
 * scrypt password hash stored in the real Firestore project behind GOOGLE_APPLICATION_CREDENTIALS.
 */

function parseArgs(argv: string[]): { email: string; displayName: string; password: string } {
  const read = (flag: string): string | undefined => {
    const index = argv.indexOf(flag);
    return index === -1 ? undefined : argv[index + 1];
  };
  const email = read("--email");
  const displayName = read("--display-name") ?? "Super Admin";
  const password = read("--password") ?? randomBytes(18).toString("base64url");
  if (!email) throw new Error("Usage: tsx scripts/admin-bootstrap-live.ts --email <email> [--display-name <name>] [--password <password>]");
  return { email, displayName, password };
}

function roleSlugClaimId(slug: string): string {
  const normalized = slug.toLocaleLowerCase("en-US").replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return createHash("sha256").update(`role-slug\0${normalized}`, "utf8").digest("hex");
}

async function main(): Promise<void> {
  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS must point at the project service account key");
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error("Emulator host variables must be unset for a live bootstrap");
  }
  const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as ServiceAccount;
  const projectId = serviceAccount.projectId ?? process.env.FIREBASE_PROJECT_ID ?? "";
  if (!projectId || projectId === "demo-bemotion") throw new Error("A real (non-emulator) Firebase project is required");

  const options = parseArgs(process.argv.slice(2));
  const email = options.email.trim().normalize("NFKC");
  const normalizedEmail = email.toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !options.displayName.trim() || options.displayName.length > 120 || options.password.length < 12 || options.password.length > 256) {
    throw new Error("Provide a valid email, display name and a password of at least 12 characters");
  }

  initializeApp({ credential: cert(serviceAccount), projectId });
  const db = getFirestore();
  const actorId = "system-bootstrap";

  await db.runTransaction(async (transaction) => {
    const snapshots = await Promise.all(defaultRoles.flatMap((role) => [
      transaction.get(db.collection("roles").doc(role.id)),
      transaction.get(db.collection("uniqueKeys").doc(roleSlugClaimId(role.id))),
    ]));
    defaultRoles.forEach((role, index) => {
      const roleSnapshot = snapshots[index * 2];
      const claimSnapshot = snapshots[index * 2 + 1];
      if (!claimSnapshot.exists) {
        transaction.create(db.collection("uniqueKeys").doc(roleSlugClaimId(role.id)), {
          schemaVersion: 1, namespace: "role-slug", normalizedKey: role.id, ownerCollection: "roles", ownerId: role.id, state: "claimed", claimedBy: actorId,
          createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId,
        });
      }
      if (!roleSnapshot.exists) {
        transaction.create(db.collection("roles").doc(role.id), {
          schemaVersion: 1, name: role.name, normalizedName: role.name.normalize("NFKC").trim().toLowerCase(), slug: role.id, description: role.description,
          permissionKeys: role.id === "super-admin" ? [...permissionKeys] : [...role.permissions],
          status: "active", isSystemRole: role.system, version: 1,
          createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId,
        });
      }
    });
  });

  const uid = randomUUID().replaceAll("-", "");
  const profileRef = db.collection("adminUsers").doc(uid);
  await db.runTransaction(async (transaction) => {
    const existing = await db.collection("adminUsers").where("normalizedEmail", "==", normalizedEmail).limit(1).get();
    const target = existing.docs[0]?.ref ?? profileRef;
    const snapshot = await transaction.get(target);
    const now = FieldValue.serverTimestamp();
    const payload = {
      schemaVersion: 1, authUid: snapshot.exists ? (snapshot.data()?.authUid as string) : target.id, email, normalizedEmail,
      displayName: options.displayName, status: "active", roleIds: [...new Set([...((snapshot.data()?.roleIds as string[] | undefined) ?? []), "super-admin"])],
      passwordHash: hashPassword(options.password), lastLoginAt: null, securityVersion: (snapshot.data()?.securityVersion as number | undefined) ?? 1,
      updatedAt: now, createdBy: actorId, updatedBy: actorId,
    };
    if (snapshot.exists) {
      transaction.update(target, payload);
    } else {
      transaction.create(target, { ...payload, createdAt: now });
    }
    transaction.create(db.collection("auditLogs").doc(), {
      schemaVersion: 1, actorId, actorType: "system", action: "admin.super_admin.bootstrapped",
      resourceType: "adminUser", resourceId: payload.authUid, requestId: randomUUID(),
      changeSummary: { changedFields: ["status", "roleIds", "passwordHash"] }, metadata: { project: projectId },
      timestamp: FieldValue.serverTimestamp(),
    });
  });

  const stored = await db.collection("adminUsers").where("normalizedEmail", "==", normalizedEmail).limit(1).get();
  const storedUid = stored.docs[0]?.data().authUid as string | undefined;
  const rolesCount = (await db.collection("roles").count().get()).data().count;
  process.stdout.write(`Live bootstrap complete for project ${projectId}.\n`);
  process.stdout.write(`adminEmail=${email}\n`);
  process.stdout.write(`adminPassword=${options.password}\n`);
  process.stdout.write(`uid=${storedUid ?? uid}\n`);
  process.stdout.write(`rolesSeeded=${rolesCount}\n`);
  void Timestamp;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Live bootstrap failed"}\n`);
  process.exitCode = 1;
});
