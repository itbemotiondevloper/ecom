import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, describe, it } from "vitest";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";

const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const address = firestoreHost?.match(/^(127\.0\.0\.1|localhost):(\d+)$/);
assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost, authHost });
if (!address) throw new Error("Firestore emulator address is invalid");

let environment: Awaited<ReturnType<typeof initializeTestEnvironment>>;

beforeAll(async () => {
  const rules = await readFile(new URL("../../firestore.rules", import.meta.url), "utf8");
  environment = await initializeTestEnvironment({ projectId: emulatorProjectId, firestore: { host: address[1], port: Number(address[2]), rules } });
});

afterAll(async () => {
  await environment?.cleanup();
});

describe("default-deny Firestore rules", () => {
  it("denies unauthenticated reads and writes", async () => {
    const firestore = environment.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(firestore, "products", "private-product")));
    await assertFails(setDoc(doc(firestore, "orders", "private-order"), { status: "paid" }));
  });

  it("denies signed-in browser access to privileged documents", async () => {
    const firestore = environment.authenticatedContext("admin-test").firestore();
    await assertFails(getDoc(doc(firestore, "roles", "owner")));
    await assertFails(setDoc(doc(firestore, "inventory", "warehouse_variant"), { onHandQuantity: 1 }));
  });
});
