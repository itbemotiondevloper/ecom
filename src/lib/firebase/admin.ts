import "server-only";
import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getServerEnv } from "@/config/env";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";

export function getAdminFirestore() {
  const env = getServerEnv();
  const emulatorHost = env.FIRESTORE_EMULATOR_HOST;
  const projectId = env.FIREBASE_PROJECT_ID ?? process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
  if (emulatorHost) assertEmulatorOnly({ projectId: projectId ?? emulatorProjectId, firestoreHost: emulatorHost, authHost: env.FIREBASE_AUTH_EMULATOR_HOST });
  const existingApp = getApps()[0];
  if (existingApp) {
    if (emulatorHost && existingApp.options.projectId !== emulatorProjectId) throw new Error("Refusing to use a Firebase app outside the demo emulator project");
    return getFirestore(existingApp);
  }
  const options = emulatorHost
    ? { projectId: emulatorProjectId }
    : {
        projectId: env.FIREBASE_PROJECT_ID,
        credential: env.FIREBASE_ADMIN_CLIENT_EMAIL && env.FIREBASE_ADMIN_PRIVATE_KEY
          ? cert({ projectId: env.FIREBASE_PROJECT_ID ?? "", clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL, privateKey: env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, "\n") })
          : applicationDefault(),
      };
  const app = initializeApp(options);
  return getFirestore(app);
}
