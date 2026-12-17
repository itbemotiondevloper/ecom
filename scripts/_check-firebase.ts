import { readFileSync } from "node:fs";
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { GoogleAuth } from "google-auth-library";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS is not set");
const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as ServiceAccount & { project_id?: string; client_email?: string };

initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.projectId ?? serviceAccount.project_id });
const db = getFirestore();
const collections = await db.listCollections();
const project = serviceAccount.projectId ?? serviceAccount.project_id ?? "";
process.stdout.write(`project=${project}\n`);
process.stdout.write(`serviceAccount=${serviceAccount.clientEmail ?? serviceAccount.client_email}\n`);
process.stdout.write(`collections=${collections.map((c) => c.id).join(",") || "(none)"}\n`);

const probe = db.collection("_health").doc("probe");
await probe.set({ ok: true, at: new Date().toISOString() });
const probeSnapshot = await probe.get();
process.stdout.write(`writeRead=${probeSnapshot.data()?.ok === true}\n`);
await probe.delete();

try {
  const users = await getAuth().listUsers(5);
  process.stdout.write(`authUsers=${users.users.length}\n`);
} catch (error) {
  process.stdout.write(`authError=${error instanceof Error ? error.message : String(error)}\n`);
}

const googleAuth = new GoogleAuth({ keyFile: keyPath, scopes: ["https://www.googleapis.com/auth/cloud-platform"] });
const client = await googleAuth.getClient();
const token = await client.getAccessToken();
const response = await fetch(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`, {
  headers: { Authorization: `Bearer ${token.token}` },
});
process.stdout.write(`identityConfigStatus=${response.status}\n`);
if (response.ok) {
  const config = (await response.json()) as { signIn?: { email?: { enabled?: boolean; passwordRequired?: boolean } } };
  process.stdout.write(`emailSignIn=${JSON.stringify(config.signIn?.email ?? null)}\n`);
}
