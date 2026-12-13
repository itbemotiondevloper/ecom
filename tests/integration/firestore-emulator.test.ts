import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
if (!emulatorHost || !/^(127\.0\.0\.1|localhost):\d+$/.test(emulatorHost)) {
  throw new Error("Integration tests require the local Firestore emulator; refusing non-local targets");
}

const app = initializeApp({ projectId: "demo-bemotion" }, "integration-firestore");
const db = getFirestore(app);

afterAll(async () => {
  await deleteApp(app);
});

describe("Firestore emulator", () => {
  it("writes and reads an isolated test document", async () => {
    const reference = db.collection("_integrationTests").doc(randomUUID());
    await reference.set({ status: "ok", createdAt: new Date() });
    const snapshot = await reference.get();
    expect(snapshot.data()?.status).toBe("ok");
    await reference.delete();
  });
});
