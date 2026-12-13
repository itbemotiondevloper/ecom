export const emulatorProjectId = "demo-bemotion";

export interface EmulatorTarget {
  projectId: string;
  firestoreHost?: string;
  authHost?: string;
  environment?: NodeJS.ProcessEnv;
}

function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return false;
  const match = /^(127\.0\.0\.1|localhost):([1-9][0-9]{0,4})$/.exec(host);
  return Boolean(match && Number(match[2]) <= 65535);
}

export function assertEmulatorOnly(target: EmulatorTarget): void {
  const environment = target.environment ?? process.env;
  if (environment.NODE_ENV === "production") throw new Error("Emulator tests are forbidden in production mode");
  if (target.projectId !== emulatorProjectId) throw new Error(`Emulator project must be ${emulatorProjectId}`);
  if (!isLoopbackHost(target.firestoreHost)) throw new Error("A local Firestore emulator host is required");
  if (target.authHost && !isLoopbackHost(target.authHost)) throw new Error("Auth emulator host must resolve to loopback");
  for (const key of ["FIREBASE_PROJECT_ID", "GCLOUD_PROJECT", "GOOGLE_CLOUD_PROJECT"] as const) {
    const configuredProject = environment[key];
    if (configuredProject && configuredProject !== emulatorProjectId) throw new Error(`Refusing emulator tests with ${key} outside the demo project`);
  }
}
