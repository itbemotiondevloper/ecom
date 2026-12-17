/**
 * Creates all required Firestore composite indexes using the Firebase Admin SDK credentials.
 * Uses the Firebase Admin SDK's service account to call the Firestore Management API.
 */
import { readFileSync } from "node:fs";
import { GoogleAuth } from "google-auth-library";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS not set");
const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as { project_id: string };
const projectId = serviceAccount.project_id;

const auth = new GoogleAuth({
  keyFile: keyPath,
  scopes: [
    "https://www.googleapis.com/auth/cloud-platform",
    "https://www.googleapis.com/auth/datastore",
    "https://www.googleapis.com/auth/firebase",
  ],
});
const client = await auth.getClient();
const tokenResult = await client.getAccessToken();
const token = tokenResult.token;
if (!token) throw new Error("Could not get access token");

const BASE = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/collectionGroups`;

type IndexField = { fieldPath: string; order?: "ASCENDING" | "DESCENDING"; arrayConfig?: "CONTAINS" };
const indexes: { col: string; fields: IndexField[] }[] = [
  // ── Catalog ──
  { col: "products", fields: [{ fieldPath: "publicationStatus", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "categories", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "brands", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "collections", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "attributes", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  // ── Commerce ──
  { col: "orders", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "orders", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "orders", fields: [{ fieldPath: "paymentStatus", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "orders", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "paymentStatus", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  // ── Marketing ──
  { col: "coupons", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "coupons", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  // ── Shipping ──
  { col: "shippingZones", fields: [{ fieldPath: "createdAt", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "shippingRates", fields: [{ fieldPath: "createdAt", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "shippingRates", fields: [{ fieldPath: "zoneId", order: "ASCENDING" }, { fieldPath: "createdAt", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "shipments", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "shipments", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  // ── Payments ──
  { col: "payments", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "payments", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "payments", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "amountMinor", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "refunds", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "refunds", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  // ── Admin ──
  { col: "adminUsers", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "adminUsers", fields: [{ fieldPath: "normalizedEmail", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "roles", fields: [{ fieldPath: "normalizedName", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "auditLogs", fields: [{ fieldPath: "actorId", order: "ASCENDING" }, { fieldPath: "timestamp", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "auditLogs", fields: [{ fieldPath: "timestamp", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "auditLogs", fields: [{ fieldPath: "resourceType", order: "ASCENDING" }, { fieldPath: "timestamp", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  // ── CMS / content ──
  { col: "heroSlides", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "features", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "testimonials", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "blogs", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "updatedAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "pages", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "updatedAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "pages", fields: [{ fieldPath: "slug", order: "ASCENDING" }, { fieldPath: "status", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "banners", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  // ── Customers / inventory ──
  { col: "customerProfiles", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "inventory", fields: [{ fieldPath: "warehouseId", order: "ASCENDING" }, { fieldPath: "updatedAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "bulkOrders", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "bulkOrders", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "contactQueries", fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "contactQueries", fields: [{ fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
];

let created = 0;
let skipped = 0;
let failed = 0;

for (const idx of indexes) {
  const url = `${BASE}/${idx.col}/indexes`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ queryScope: "COLLECTION", fields: idx.fields }),
  });
  const text = await res.text();
  const fields = idx.fields.map((f) => `${f.fieldPath}:${f.order ?? f.arrayConfig}`).join(", ");
  if (res.status === 409 || text.includes("ALREADY_EXISTS") || text.includes("already exists")) {
    process.stdout.write(`SKIP  ${idx.col} [${fields}]\n`);
    skipped++;
  } else if (res.ok) {
    process.stdout.write(`OK    ${idx.col} [${fields}] — building...\n`);
    created++;
  } else if (text.includes("FAILED_PRECONDITION") && text.includes("already")) {
    process.stdout.write(`SKIP  ${idx.col} [${fields}] (precondition/exists)\n`);
    skipped++;
  } else {
    process.stdout.write(`FAIL  ${idx.col} [${fields}] => ${res.status}: ${text.slice(0, 150)}\n`);
    failed++;
  }
}

process.stdout.write(`\nDone: ${created} created, ${skipped} skipped, ${failed} failed\n`);
process.stdout.write("Indexes take 1-5 minutes to build. Re-run this script to verify they all exist.\n");
