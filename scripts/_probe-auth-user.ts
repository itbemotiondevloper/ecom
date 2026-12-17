import { readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS is not set");
const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as Record<string, unknown>;
initializeApp({ credential: cert(serviceAccount as never), projectId: serviceAccount.project_id as string });
try {
  const user = await getAuth().createUser({ email: "probe-delete-me@example.com", password: "Probe-Passw0rd!234", emailVerified: true });
  process.stdout.write(`created=${user.uid}\n`);
  await getAuth().deleteUser(user.uid);
  process.stdout.write("deleted=ok\n");
} catch (error) {
  const err = error as { code?: string; message?: string };
  process.stdout.write(`errorCode=${err.code}\nerrorMessage=${err.message}\n`);
}
