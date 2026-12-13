import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { assertEmulatorOnly, emulatorProjectId } from "@/lib/firebase/emulator-safety";
import { categoryDocumentSchema, categoryWriteSchema } from "@/server/db/schemas/catalog";
import { queryPage, type PageOptions } from "@/server/db/pagination";
import { createValidatedDocument } from "@/server/db/serialization";

assertEmulatorOnly({ projectId: emulatorProjectId, firestoreHost: process.env.FIRESTORE_EMULATOR_HOST });
const app = initializeApp({ projectId: emulatorProjectId }, "pagination-integration");
const database = getFirestore(app);
const prefix = `it-pagination-${randomUUID().replaceAll("-", "")}`;
const references: DocumentReference[] = [];
const collection = database.collection("categories");

const options = (overrides: Partial<PageOptions> = {}): PageOptions => ({
  limit: 2,
  sortField: "displayOrder",
  direction: "asc",
  allowedSortFields: ["displayOrder", "updatedAt"],
  allowedFilters: ["status", "parentId"],
  filters: [{ field: "parentId", operator: "==", value: prefix }, { field: "status", operator: "==", value: "active" }],
  ...overrides,
});

async function seed(values: readonly { order: number; status?: "active" | "inactive"; suffix?: string }[]): Promise<string[]> {
  const ids = values.map((value, index) => `${prefix}-${value.suffix ?? String(index).padStart(3, "0")}`);
  const docs = ids.map((id) => collection.doc(id));
  references.push(...docs);
  await Promise.all(docs.map((reference, index) => createValidatedDocument(reference, categoryWriteSchema, {
    name: `Category ${index}`, slug: `it-${randomUUID().replaceAll("-", "").toLowerCase()}`, parentId: prefix, ancestorIds: [], description: "", image: null,
    status: values[index].status ?? "active", displayOrder: values[index].order, seo: { noIndex: true },
  }, "integration-test")));
  return ids;
}

afterEach(async () => {
  await Promise.all(references.splice(0).map((reference) => reference.delete().catch(() => undefined)));
});
afterAll(async () => deleteApp(app));

describe("validated cursor pagination", () => {
  it("returns first, second, third and final pages without repeats for duplicate sort values", async () => {
    const ids = await seed([{ order: 0, suffix: "a" }, { order: 0, suffix: "b" }, { order: 1, suffix: "c" }, { order: 1, suffix: "d" }, { order: 2, suffix: "e" }]);
    const seen: string[] = [];
    let page = await queryPage(collection, categoryDocumentSchema, options());
    expect(page.items.map((item) => item.id)).toEqual(ids.slice(0, 2));
    expect(page.nextCursor).toBeTruthy(); seen.push(...page.items.map((item) => item.id));
    page = await queryPage(collection, categoryDocumentSchema, options({ cursor: page.nextCursor ?? undefined }));
    expect(page.items.map((item) => item.id)).toEqual(ids.slice(2, 4));
    expect(page.nextCursor).toBeTruthy(); seen.push(...page.items.map((item) => item.id));
    page = await queryPage(collection, categoryDocumentSchema, options({ cursor: page.nextCursor ?? undefined }));
    expect(page.items.map((item) => item.id)).toEqual(ids.slice(4));
    expect(page.nextCursor).toBeNull(); seen.push(...page.items.map((item) => item.id));
    expect(new Set(seen).size).toBe(ids.length);
    expect(seen).toEqual(ids);
  });

  it("returns empty, single-document, and exact-page-size collections correctly", async () => {
    expect((await queryPage(collection, categoryDocumentSchema, options())).items).toEqual([]);
    await seed([{ order: 1 }]);
    const single = await queryPage(collection, categoryDocumentSchema, options());
    expect(single.items).toHaveLength(1); expect(single.nextCursor).toBeNull();
    await afterEachCleanup();
    await seed([{ order: 1 }, { order: 2 }]);
    const exact = await queryPage(collection, categoryDocumentSchema, options());
    expect(exact.items).toHaveLength(2); expect(exact.nextCursor).toBeNull();
  });

  it("supports ascending and descending ordering with document ID tie-breakers", async () => {
    const ids = await seed([{ order: 1, suffix: "a" }, { order: 1, suffix: "b" }, { order: 2, suffix: "c" }]);
    const asc = await queryPage(collection, categoryDocumentSchema, options({ limit: 10 }));
    const desc = await queryPage(collection, categoryDocumentSchema, options({ limit: 10, direction: "desc" }));
    expect(asc.items.map((item) => item.id)).toEqual(ids);
    expect(desc.items.map((item) => item.id)).toEqual([ids[2], ids[1], ids[0]]);
  });

  it("applies valid filters and rejects unapproved filters and sort fields", async () => {
    await seed([{ order: 1, status: "active" }, { order: 2, status: "inactive" }]);
    const filtered = await queryPage(collection, categoryDocumentSchema, options({ limit: 10 }));
    expect(filtered.items).toHaveLength(1);
    await expect(queryPage(collection, categoryDocumentSchema, options({ filters: [{ field: "name", operator: "==", value: "x" }] }))).rejects.toThrow("Unsupported filter field");
    await expect(queryPage(collection, categoryDocumentSchema, options({ sortField: "name" }))).rejects.toThrow("Unsupported sort field");
  });

  it("rejects malformed, type-invalid and query-incompatible cursors", async () => {
    await seed([{ order: 1 }, { order: 2 }, { order: 3 }]);
    const first = await queryPage(collection, categoryDocumentSchema, options());
    await expect(queryPage(collection, categoryDocumentSchema, options({ cursor: "not-a-cursor" }))).rejects.toThrow("Invalid pagination cursor");
    if (!first.nextCursor) throw new Error("Expected cursor fixture for rejection checks");
    const decoded = JSON.parse(Buffer.from(first.nextCursor, "base64url").toString("utf8")) as Record<string, unknown>;
    await expect(queryPage(collection, categoryDocumentSchema, options({ cursor: Buffer.from(JSON.stringify({ ...decoded, valueType: "boolean" }), "utf8").toString("base64url") }))).rejects.toThrow("Invalid pagination cursor");
    await expect(queryPage(collection, categoryDocumentSchema, options({ cursor: first.nextCursor, direction: "desc" }))).rejects.toThrow("Invalid pagination cursor");
    await expect(queryPage(collection, categoryDocumentSchema, options({ cursor: first.nextCursor, filters: [{ field: "parentId", operator: "==", value: prefix }, { field: "status", operator: "==", value: "inactive" }] }))).rejects.toThrow("Invalid pagination cursor");
    await expect(queryPage(database.collection("brands"), categoryDocumentSchema, options({ cursor: first.nextCursor }))).rejects.toThrow("Invalid pagination cursor");
  });

  it("enforces minimum and maximum page sizes and supports timestamp cursors", async () => {
    await expect(queryPage(collection, categoryDocumentSchema, options({ limit: 0 }))).rejects.toThrow();
    await expect(queryPage(collection, categoryDocumentSchema, options({ limit: 101 }))).rejects.toThrow();
    const ids = await seed(Array.from({ length: 101 }, (_, index) => ({ order: 0, suffix: `bulk-${String(index).padStart(3, "0")}` })));
    const first = await queryPage(collection, categoryDocumentSchema, options({ limit: 100 }));
    expect(first.items).toHaveLength(100); expect(first.nextCursor).toBeTruthy();
    const second = await queryPage(collection, categoryDocumentSchema, options({ limit: 100, cursor: first.nextCursor ?? undefined }));
    expect(second.items.map((item) => item.id)).toEqual([ids[100]]); expect(second.nextCursor).toBeNull();

    const timestampFirst = await queryPage(collection, categoryDocumentSchema, options({ sortField: "updatedAt", limit: 100, filters: [{ field: "parentId", operator: "==", value: prefix }] }));
    expect(timestampFirst.nextCursor).toBeTruthy();
    const timestampSecond = await queryPage(collection, categoryDocumentSchema, options({ sortField: "updatedAt", limit: 100, cursor: timestampFirst.nextCursor ?? undefined, filters: [{ field: "parentId", operator: "==", value: prefix }] }));
    expect(timestampSecond.items).toHaveLength(1); expect(timestampSecond.nextCursor).toBeNull();
  }, 60_000);

  it("preserves submillisecond timestamp precision across cursor pages", async () => {
    const ids = await seed([{ order: 0, suffix: "z-earlier" }, { order: 0, suffix: "y-middle" }, { order: 0, suffix: "a-later" }]);
    const nanos = [100_001_000, 100_002_000, 100_003_000];
    await Promise.all(references.map((reference, index) => reference.update({ updatedAt: new Timestamp(1_700_000_000, nanos[index]) })));
    const queryOptions = options({
      sortField: "updatedAt",
      filters: [{ field: "parentId", operator: "==", value: prefix }],
    });
    const first = await queryPage(collection, categoryDocumentSchema, queryOptions);
    expect(first.items.map((item) => item.id)).toEqual(ids.slice(0, 2));
    expect(first.nextCursor).toBeTruthy();
    const second = await queryPage(collection, categoryDocumentSchema, { ...queryOptions, cursor: first.nextCursor ?? undefined });
    expect(second.items.map((item) => item.id)).toEqual([ids[2]]);
    expect(second.nextCursor).toBeNull();
  });
});

async function afterEachCleanup() {
  await Promise.all(references.splice(0).map((reference) => reference.delete().catch(() => undefined)));
}
