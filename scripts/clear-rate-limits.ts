// Dev utility: clear all rate limit buckets so blocked IPs can retry immediately.
// Never run against production.
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS not set");
const sa = JSON.parse(readFileSync(credPath, "utf8"));
initializeApp({ credential: cert(sa), projectId: sa.project_id });

const db = getFirestore();
const snap = await db.collection("rateLimits").get();
if (snap.empty) { console.log("No rate limit buckets found."); process.exit(0); }
const batch = db.batch();
for (const doc of snap.docs) batch.delete(doc.ref);
await batch.commit();
console.log(`Cleared ${snap.size} rate limit bucket(s).`);
