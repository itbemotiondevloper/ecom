import { readFileSync } from "node:fs";
import { GoogleAuth } from "google-auth-library";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS not set");
const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as { project_id: string };
const projectId = serviceAccount.project_id;
const googleAuth = new GoogleAuth({ keyFile: keyPath, scopes: ["https://www.googleapis.com/auth/cloud-platform", "https://www.googleapis.com/auth/datastore"] });
const client = await googleAuth.getClient();
const token = (await client.getAccessToken()).token!;

const BASE = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/collectionGroups`;

const indexes = [
  { col: "products",      fields: [{ fieldPath: "publicationStatus", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "categories",    fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "collections",   fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "heroSlides",    fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "features",      fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "testimonials",  fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "displayOrder", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "blogs",         fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "updatedAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "pages",         fields: [{ fieldPath: "slug", order: "ASCENDING" }, { fieldPath: "status", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "adminUsers",    fields: [{ fieldPath: "status", order: "ASCENDING" }, { fieldPath: "createdAt", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "adminUsers",    fields: [{ fieldPath: "normalizedEmail", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "roles",         fields: [{ fieldPath: "normalizedName", order: "ASCENDING" }, { fieldPath: "__name__", order: "ASCENDING" }] },
  { col: "auditLogs",     fields: [{ fieldPath: "actorId", order: "ASCENDING" }, { fieldPath: "timestamp", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "auditLogs",     fields: [{ fieldPath: "resourceType", order: "ASCENDING" }, { fieldPath: "resourceId", order: "ASCENDING" }, { fieldPath: "timestamp", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
  { col: "auditLogs",     fields: [{ fieldPath: "timestamp", order: "DESCENDING" }, { fieldPath: "__name__", order: "DESCENDING" }] },
];

for (const idx of indexes) {
  const url = `${BASE}/${idx.col}/indexes`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ queryScope: "COLLECTION", fields: idx.fields }),
  });
  const text = await res.text();
  if (res.status === 409 || text.includes("ALREADY_EXISTS")) {
    process.stdout.write(`SKIP  ${idx.col} [already exists]\n`);
  } else if (res.ok) {
    const op = JSON.parse(text) as { name?: string };
    process.stdout.write(`OK    ${idx.col} -> ${op.name ?? "building"}\n`);
  } else {
    process.stdout.write(`FAIL  ${idx.col} -> ${res.status} ${text.slice(0, 200)}\n`);
  }
}

process.stdout.write("Done — indexes building in the background (may take 1-2 min).\n");
