import { assertEmulatorOnly } from "../src/lib/firebase/emulator-safety";
import { getDatabase } from "../src/server/db/firestore";
import { migrations } from "../src/server/db/migrations/registry";
import { runMigrations } from "../src/server/db/migrations/runner";

async function main() {
  assertEmulatorOnly({
    projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? "",
    firestoreHost: process.env.FIRESTORE_EMULATOR_HOST,
    authHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
  });
  const dryRun = process.argv.includes("--dry-run");
  const results = await runMigrations(getDatabase(), migrations, { dryRun });
  process.stdout.write(`${JSON.stringify({ dryRun, migrations: results }, null, 2)}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Migration command failed"}\n`);
  process.exitCode = 1;
});
