import "server-only";
import { randomUUID } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { customerAddressesRef } from "@/server/db/firestore";
import {
  customerProfileDocumentSchema,
  customerUpdateSchema,
  customerCreateSchema,
  customerAddressWriteSchema,
  customerStatuses,
} from "@/server/db/schemas/customers";
export { customerUpdateSchema, customerCreateSchema, customerAddressWriteSchema } from "@/server/db/schemas/customers";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export const customerListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  status: z.enum(customerStatuses).optional(),
}).strict();

function iso(value: unknown): string | null {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  return typeof value === "string" && value ? value : null;
}

function serializeProfile(id: string, data: z.infer<typeof customerProfileDocumentSchema>) {
  return {
    id,
    email: data.email,
    displayName: data.displayName || "Unnamed customer",
    phone: data.phone,
    status: data.status,
    tags: data.tags,
    notes: data.notes,
    marketingOptIn: data.marketingOptIn,
    createdAt: data.createdAt.toDate().toISOString(),
  };
}

export async function listCustomers(options: z.infer<typeof customerListQuerySchema>) {
  const filters = options.status ? [{ field: "status", operator: "==" as const, value: options.status }] : [];
  const page = await queryPage(getDatabase().collection("customerProfiles"), customerProfileDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => serializeProfile(id, data)),
    nextCursor: page.nextCursor,
  };
}

async function loadAddresses(customerId: string) {
  const snapshot = await customerAddressesRef(customerId).orderBy("createdAt", "asc").limit(50).get();
  return snapshot.docs.map((document) => ({
    id: document.id,
    ...customerAddressWriteSchema.parse(document.data()),
    createdAt: iso(document.data().createdAt),
  }));
}

async function loadOrderHistory(customerId: string, email: string) {
  const db = getDatabase();
  const normalizedEmail = email.trim().toLowerCase();
  const snapshot = await db.collection("orders").orderBy("createdAt", "desc").limit(200).get();
  return snapshot.docs.filter((document) => {
    const data = document.data();
    return data.customerId === customerId || (Boolean(normalizedEmail) && String(data.customerEmail ?? "").trim().toLowerCase() === normalizedEmail);
  }).slice(0, 20).map((document) => {
    const data = document.data();
    return {
      id: document.id,
      orderNumber: String(data.orderNumber ?? document.id.slice(0, 8).toUpperCase()),
      status: String(data.status ?? "pending"),
      paymentStatus: String(data.paymentStatus ?? "pending"),
      totalMinor: Number(data.totalMinor ?? 0),
      currency: String(data.currency ?? "INR"),
      createdAt: iso(data.createdAt),
    };
  });
}

export async function getCustomer(id: string, options: { includeHistory?: boolean } = {}) {
  const ref = getDatabase().collection("customerProfiles").doc(id);
  const snapshot = await ref.get();
  if (!snapshot.exists) throw new AppError("NOT_FOUND", "Customer was not found", 404);
  const data = customerProfileDocumentSchema.parse(snapshot.data());
  if (data.deletedAt) throw new AppError("NOT_FOUND", "Customer was not found", 404);
  const profile = serializeProfile(id, data);
  const addresses = await loadAddresses(id);
  if (!options.includeHistory) return { ...profile, addresses };
  return { ...profile, addresses, orderHistory: await loadOrderHistory(id, data.email) };
}

export async function createCustomer(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = customerCreateSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("customerProfiles").doc(randomUUID().replaceAll("-", ""));
  const normalizedEmail = parsed.email.trim().toLowerCase();
  const fields = {
    authUid: null,
    email: normalizedEmail,
    displayName: parsed.displayName,
    phone: parsed.phone,
    status: parsed.status,
    tags: parsed.tags,
    notes: parsed.notes,
    marketingOptIn: parsed.marketingOptIn,
    schemaVersion: 1,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    createdBy: actor.uid,
    updatedBy: actor.uid,
  };
  await db.runTransaction(async (transaction) => {
    const existing = await transaction.get(db.collection("customerProfiles").where("email", "==", normalizedEmail).limit(1));
    if (!existing.empty) throw new AppError("CONFLICT", "A customer with this email already exists", 409);
    transaction.create(ref, fields);
    for (const address of parsed.addresses) {
      const addressRef = customerAddressesRef(ref.id).doc(randomUUID().replaceAll("-", ""));
      transaction.create(addressRef, { ...address, schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    }
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "customer.created", resourceType: "customerProfile", resourceId: ref.id, requestId, changeSummary: { changedFields: Object.keys(fields) }, metadata: {} });
  });
  return getCustomer(ref.id);
}

export async function updateCustomer(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = customerUpdateSchema.parse(input);
  const ref = getDatabase().collection("customerProfiles").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Customer was not found", 404);
    if (snapshot.data()?.deletedAt) throw new AppError("CONFLICT", "Archived customers cannot be edited", 409);
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "customer.updated", resourceType: "customerProfile", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id, ...parsed };
}

export async function updateCustomerAddresses(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = z.array(customerAddressWriteSchema).max(20).parse(input);
  const db = getDatabase();
  const profileRef = db.collection("customerProfiles").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(profileRef);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Customer was not found", 404);
    if (snapshot.data()?.deletedAt) throw new AppError("CONFLICT", "Archived customers cannot be edited", 409);
    const existing = await transaction.get(customerAddressesRef(id));
    for (const document of existing.docs) transaction.delete(document.ref);
    for (const address of parsed) {
      const addressRef = customerAddressesRef(id).doc(randomUUID().replaceAll("-", ""));
      transaction.create(addressRef, { ...address, schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    }
    transaction.update(profileRef, { updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "customer.addresses.updated", resourceType: "customerProfile", resourceId: id, requestId, changeSummary: { changedFields: ["addresses"] }, metadata: {} });
  });
  return getCustomer(id);
}
