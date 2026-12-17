import "server-only";
import { FieldValue, type Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import {
  shipmentDocumentSchema,
  shipmentStatuses,
  shippingRateBaseSchema,
  shippingRateWriteSchema,
  shippingZoneUpdateSchema,
  shippingZoneWriteSchema,
} from "@/server/db/schemas/shipping";
import { firestoreTimestampSchema } from "@/server/db/schemas/common";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import type { CurrentAdmin } from "@/server/services/admin-auth";
import { getServerEnv } from "@/config/env";

const shippingZoneDocumentSchema = shippingZoneWriteSchema.extend({
  schemaVersion: z.number().int().min(1).default(1),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: z.string().optional(),
  updatedBy: z.string().optional(),
}).passthrough();
const shippingRateDocumentSchema = shippingRateBaseSchema.extend({
  schemaVersion: z.number().int().min(1).default(1),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: z.string().optional(),
  updatedBy: z.string().optional(),
}).passthrough();

export const zoneListQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().max(1200).optional() }).strict();
export const rateListQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(50), cursor: z.string().max(1200).optional(), zoneId: z.string().min(1).max(150).optional() }).strict();
export const shipmentListQuerySchema = z.object({ limit: z.coerce.number().int().min(1).max(100).default(25), cursor: z.string().max(1200).optional(), status: z.enum(shipmentStatuses).optional() }).strict();

function iso(value: Timestamp | null | undefined) {
  return value ? value.toDate().toISOString() : null;
}

export function shippingProviderStatus() {
  const env = getServerEnv();
  return {
    provider: env.SHIPPING_PROVIDER ?? "manual",
    configured: Boolean(env.SHIPPING_PROVIDER && env.SHIPPING_API_KEY),
    instructions: "Add SHIPPING_PROVIDER, SHIPPING_API_KEY and SHIPPING_WEBHOOK_SECRET to enable automated labels, tracking sync and webhook verification. Zones, rates and manual shipments work without them.",
  };
}

export async function listZones(options: z.infer<typeof zoneListQuerySchema>) {
  const page = await queryPage(getDatabase().collection("shippingZones"), shippingZoneDocumentSchema, {
    limit: options.limit, cursor: options.cursor, sortField: "createdAt", direction: "asc", allowedSortFields: ["createdAt"], allowedFilters: [],
  });
  return {
    items: page.items.map(({ id, data }) => ({ id, name: data.name, regions: data.regions, countries: data.countries, status: data.status, createdAt: iso(data.createdAt) })),
    nextCursor: page.nextCursor,
  };
}

export async function createZone(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = shippingZoneWriteSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("shippingZones").doc();
  await db.runTransaction(async (transaction) => {
    transaction.create(ref, { ...parsed, schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "shipping_zone.created", resourceType: "shippingZone", resourceId: ref.id, requestId, changeSummary: { changedFields: ["name"] }, metadata: {} });
  });
  return { id: ref.id, ...parsed };
}

export async function updateZone(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = shippingZoneUpdateSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("shippingZones").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Shipping zone was not found", 404);
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "shipping_zone.updated", resourceType: "shippingZone", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id, ...parsed };
}

export async function archiveZone(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("shippingZones").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Shipping zone was not found", 404);
    transaction.update(ref, { status: "archived", updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "shipping_zone.archived", resourceType: "shippingZone", resourceId: id, requestId, changeSummary: { changedFields: ["status"] }, metadata: {} });
  });
  return { id, archived: true };
}

export async function listRates(options: z.infer<typeof rateListQuerySchema>) {
  const filters = options.zoneId ? [{ field: "zoneId", operator: "==" as const, value: options.zoneId }] : [];
  const page = await queryPage(getDatabase().collection("shippingRates"), shippingRateDocumentSchema, {
    limit: options.limit, cursor: options.cursor, sortField: "createdAt", direction: "asc", allowedSortFields: ["createdAt"], allowedFilters: ["zoneId"], filters,
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id, zoneId: data.zoneId, name: data.name, method: data.method, amountMinor: data.amountMinor, currency: data.currency,
      minWeightGrams: data.minWeightGrams, maxWeightGrams: data.maxWeightGrams, freeAboveMinor: data.freeAboveMinor, status: data.status, createdAt: iso(data.createdAt),
    })),
    nextCursor: page.nextCursor,
  };
}

export async function createRate(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = shippingRateWriteSchema.parse(input);
  const db = getDatabase();
  const zone = await db.collection("shippingZones").doc(parsed.zoneId).get();
  if (!zone.exists) throw new AppError("VALIDATION_ERROR", "Select an existing shipping zone", 422);
  const ref = db.collection("shippingRates").doc();
  await db.runTransaction(async (transaction) => {
    transaction.create(ref, { ...parsed, schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor.uid, updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "shipping_rate.created", resourceType: "shippingRate", resourceId: ref.id, requestId, changeSummary: { changedFields: ["name", "amountMinor"] }, metadata: { zoneId: parsed.zoneId } });
  });
  return { id: ref.id, ...parsed };
}

export async function updateRate(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = shippingRateWriteSchema.parse(input);
  const db = getDatabase();
  const ref = db.collection("shippingRates").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Shipping rate was not found", 404);
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "shipping_rate.updated", resourceType: "shippingRate", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id, ...parsed };
}

export async function archiveRate(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("shippingRates").doc(id);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Shipping rate was not found", 404);
    transaction.update(ref, { status: "archived", updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(transaction, { actorId: actor.uid, actorType: "admin", action: "shipping_rate.archived", resourceType: "shippingRate", resourceId: id, requestId, changeSummary: { changedFields: ["status"] }, metadata: {} });
  });
  return { id, archived: true };
}

export async function listShipments(options: z.infer<typeof shipmentListQuerySchema>) {
  const filters = options.status ? [{ field: "status", operator: "==" as const, value: options.status }] : [];
  const page = await queryPage(getDatabase().collection("shipments"), shipmentDocumentSchema, {
    limit: options.limit, cursor: options.cursor, sortField: "createdAt", direction: "desc", allowedSortFields: ["createdAt"], allowedFilters: ["status"], filters,
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id, orderId: data.orderId, orderNumber: data.orderNumber, carrier: data.carrier, trackingNumber: data.trackingNumber,
      status: data.status, shippedAt: iso(data.shippedAt), deliveredAt: iso(data.deliveredAt), createdAt: iso(data.createdAt),
    })),
    nextCursor: page.nextCursor,
  };
}
