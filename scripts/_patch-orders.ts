// One-off data patch: seeded orders stored paymentMethod "prepaid", which is not a
// valid paymentMethods enum value (razorpay | cod | other_online) and made the
// admin orders list fail document validation with a 500. Rewrite those documents.
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credentialsPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS must point to the demo service account");
const serviceAccount = JSON.parse(readFileSync(credentialsPath, "utf8"));
initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id });

const db = getFirestore();
const snapshot = await db.collection("orders").where("paymentMethod", "==", "prepaid").get();
if (snapshot.empty) {
  console.log("No orders require patching.");
} else {
  const batch = db.batch();
  for (const doc of snapshot.docs) {
    batch.update(doc.ref, { paymentMethod: "other_online", updatedAt: FieldValue.serverTimestamp(), updatedBy: "patch-orders-script" });
  }
  await batch.commit();
  console.log(`Patched ${snapshot.size} order document(s): paymentMethod prepaid -> other_online`);
}
