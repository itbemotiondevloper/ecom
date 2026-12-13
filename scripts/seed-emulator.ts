import { FieldValue } from "firebase-admin/firestore";
import { assertEmulatorOnly } from "../src/lib/firebase/emulator-safety";
import { getAdminFirestore } from "../src/lib/firebase/admin";
import { categoryWriteSchema } from "../src/server/db/schemas/catalog";
import { attributeWriteSchema } from "../src/server/db/schemas/catalog";
import { storeSettingsWriteSchema } from "../src/server/db/schemas/configuration";
import { schemaVersion } from "../src/server/db/schemas/common";

async function main() {
  assertEmulatorOnly({
    projectId: process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT ?? "",
    firestoreHost: process.env.FIRESTORE_EMULATOR_HOST,
    authHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
  });
  const database = getAdminFirestore();
  const actorId = "local-seed";
  const records = [
    { path: "categories/seed-general", schema: categoryWriteSchema, value: { name: "Demo category", slug: "demo-category", parentId: null, ancestorIds: [], description: "Emulator-only sample", image: null, status: "active", displayOrder: 0, seo: { noIndex: true } } },
    { path: "attributes/seed-material", schema: attributeWriteSchema, value: { key: "material", label: "Material", valueType: "option", options: [{ valueKey: "cotton", label: "Cotton" }], filterable: true, variantAxis: false, status: "active" } },
    { path: "settings/store", schema: storeSettingsWriteSchema, value: { storeName: "Local Demo Store", defaultCurrency: "INR", timeZone: "Asia/Kolkata", locale: "en-IN", taxDisplayMode: "exclusive" } },
  ] as const;

  await database.runTransaction(async (transaction) => {
    for (const record of records) {
      const reference = database.doc(record.path);
      const snapshot = await transaction.get(reference);
      if (snapshot.exists) continue;
      const value = record.schema.parse(record.value);
      transaction.create(reference, { ...value, schemaVersion, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId });
    }
  });
  process.stdout.write("Seeded demo documents in the local Firestore emulator.\n");
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Emulator seed failed"}\n`);
  process.exitCode = 1;
});
