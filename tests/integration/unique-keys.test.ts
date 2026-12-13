import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { DatabaseConflictError } from "@/server/db/errors";
import { canonicalVariantCombination } from "@/server/db/unique-key-codec";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";
import { createWithUniqueKeys, releaseUniqueKeys } from "@/server/repositories/unique-keys";

assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost: process.env.FIRESTORE_EMULATOR_HOST });
const app = initializeApp({ projectId: emulatorProjectId }, "unique-key-integration");
const database = getFirestore(app);
const payloadSchema = z.object({ name: z.string().min(1) }).strict();

afterAll(async () => deleteApp(app));

describe("transactional unique keys", () => {
  it("allows exactly one concurrent claim and creates its resource in the same transaction", async () => {
    const productId = `it-product-${randomUUID().replaceAll("-", "")}`;
    const product = database.collection("products").doc(productId);
    await product.create({ testOnly: true });
    const ownerCollection = `products/${productId}/variants`;
    const attemptIds = Array.from({ length: 8 }, (_, index) => `it-product-${index}-${randomUUID().replaceAll("-", "")}`);
    const canonical = canonicalVariantCombination(productId, [{ attributeId: "size", valueKey: "m" }]);
    const results = await Promise.allSettled(attemptIds.map((ownerId) => database.runTransaction((transaction) => createWithUniqueKeys(transaction, {
      resource: product.collection("variants").doc(ownerId),
      schema: payloadSchema,
      input: { name: ownerId },
      claims: [
        { namespace: "product-sku", value: "same-sku", ownerCollection, ownerId, actorId: "integration-test" },
        { namespace: "product-variant-combination", value: canonical, ownerCollection, ownerId, actorId: "integration-test" },
      ],
    }))));
    const successful = results.flatMap((result, index) => result.status === "fulfilled" ? [attemptIds[index]] : []);
    expect(successful).toHaveLength(1);
    for (const result of results) {
      if (result.status === "rejected") expect(result.reason).toBeInstanceOf(DatabaseConflictError);
    }
    const key = await database.collection("uniqueKeys").where("normalizedKey", "==", "SAME-SKU").get();
    expect(key.size).toBe(1);
    expect(key.docs[0].data().ownerId).toBe(successful[0]);
    const combination = await database.collection("uniqueKeys").where("namespace", "==", "product-variant-combination").get();
    expect(combination.size).toBe(1);
    const resources = await Promise.all(attemptIds.map((id) => product.collection("variants").doc(id).get()));
    expect(resources.filter((resource) => resource.exists).map((resource) => resource.id)).toEqual(successful);

    await database.runTransaction(async (transaction) => {
      await releaseUniqueKeys(transaction, [
        { claim: { namespace: "product-sku", value: "same-sku", ownerId: successful[0], actorId: "integration-test" } },
        { claim: { namespace: "product-variant-combination", value: canonical, ownerId: successful[0], actorId: "integration-test" }, disposition: "archived" },
      ]);
    });
    const blockedId = `it-blocked-${randomUUID().replaceAll("-", "")}`;
    await expect(database.runTransaction((transaction) => createWithUniqueKeys(transaction, {
      resource: product.collection("variants").doc(blockedId), schema: payloadSchema, input: { name: blockedId },
      claims: [
        { namespace: "product-sku", value: "blocked-sku", ownerCollection, ownerId: blockedId, actorId: "integration-test" },
        { namespace: "product-variant-combination", value: canonical, ownerCollection, ownerId: blockedId, actorId: "integration-test" },
      ],
    }))).rejects.toBeInstanceOf(DatabaseConflictError);

    const replacementId = `it-replacement-${randomUUID().replaceAll("-", "")}`;
    await database.runTransaction((transaction) => createWithUniqueKeys(transaction, {
      resource: product.collection("variants").doc(replacementId), schema: payloadSchema, input: { name: replacementId },
      claims: [
        { namespace: "product-sku", value: "same-sku", ownerCollection, ownerId: replacementId, actorId: "integration-test" },
        { namespace: "product-variant-combination", value: canonicalVariantCombination(productId, [{ attributeId: "size", valueKey: "l" }]), ownerCollection, ownerId: replacementId, actorId: "integration-test" },
      ],
    }));
    const reclaimedKey = await key.docs[0].ref.get();
    expect(reclaimedKey.data()?.ownerId).toBe(replacementId);

    const combinationDocs = await database.collection("uniqueKeys").where("namespace", "==", "product-variant-combination").get();
    const createdResources = [...resources.filter((resource) => resource.exists).map((resource) => resource.ref), product.collection("variants").doc(replacementId)];
    await Promise.all([...key.docs.map((doc) => doc.ref.delete()), ...combinationDocs.docs.map((doc) => doc.ref.delete()), ...createdResources.map((ref) => ref.delete()), product.delete()]);
  });
});
