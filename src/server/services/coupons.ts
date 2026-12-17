import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { appendAuditLog } from "@/server/repositories/audit-logs";
import { createWithUniqueKey, replaceUniqueKeys, releaseUniqueKey } from "@/server/repositories/unique-keys";
import type { CurrentAdmin } from "@/server/services/admin-auth";

export const couponStatuses = ["active", "inactive", "archived"] as const;
export const couponDiscountTypes = ["percentage", "fixed"] as const;

const isoDateTime = z.string().datetime({ offset: true });
const codeSchema = z.string().trim().min(2).max(40).transform((value) => value.toUpperCase()).refine((value) => /^[A-Z0-9][A-Z0-9_-]*$/.test(value), "Use uppercase letters, numbers, dashes or underscores");

const canonicalCouponSchema = z.object({
  code: codeSchema,
  description: z.string().trim().max(500).default(""),
  discountType: z.enum(couponDiscountTypes),
  percentOffBps: z.number().int().min(0).max(10_000).default(0),
  amountOffMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  minimumOrderMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  maximumDiscountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  usageLimit: z.number().int().min(0).max(100_000_000).default(0),
  perCustomerLimit: z.number().int().min(0).max(10_000).default(0),
  productIds: z.array(z.string().min(1).max(150)).max(200).default([]),
  categoryIds: z.array(z.string().min(1).max(150)).max(100).default([]),
  startsAt: isoDateTime.nullable().default(null),
  endsAt: isoDateTime.nullable().default(null),
  status: z.enum(couponStatuses).default("active"),
}).strict();

const legacyCouponSchema = z.object({
  code: codeSchema,
  description: z.string().trim().max(500).default(""),
  discountType: z.enum(["percent", "fixed", "percentage"]),
  discountValue: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  minOrderMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  minimumOrderMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  maximumDiscountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
  maxUsage: z.number().int().min(0).max(100_000_000).default(0),
  usageLimit: z.number().int().min(0).max(100_000_000).optional(),
  perCustomerLimit: z.number().int().min(0).max(10_000).default(0),
  productIds: z.array(z.string().min(1).max(150)).max(200).default([]),
  categoryIds: z.array(z.string().min(1).max(150)).max(100).default([]),
  startDate: z.string().nullable().optional(),
  endDate: z.string().nullable().optional(),
  startsAt: isoDateTime.nullable().optional(),
  endsAt: isoDateTime.nullable().optional(),
  status: z.enum(couponStatuses).default("active"),
}).strict();

function toIsoOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

export const couponWriteSchema = z.union([canonicalCouponSchema, legacyCouponSchema]).transform((value) => {
  const discountType = value.discountType === "percent" ? "percentage" : value.discountType === "fixed" ? "fixed" : "percentage";
  const legacy = value as z.infer<typeof legacyCouponSchema>;
  const canonical = value as z.infer<typeof canonicalCouponSchema>;
  const percentOffBps = "percentOffBps" in canonical && value.discountType !== "percent"
    ? canonical.percentOffBps
    : discountType === "percentage" ? legacy.discountValue : 0;
  const amountOffMinor = "amountOffMinor" in canonical && value.discountType !== "percent"
    ? canonical.amountOffMinor
    : discountType === "fixed" ? legacy.discountValue : 0;
  return {
    code: value.code,
    description: value.description ?? "",
    discountType,
    percentOffBps,
    amountOffMinor,
    minimumOrderMinor: canonical.minimumOrderMinor ?? legacy.minimumOrderMinor ?? legacy.minOrderMinor ?? 0,
    maximumDiscountMinor: canonical.maximumDiscountMinor ?? legacy.maximumDiscountMinor ?? 0,
    usageLimit: canonical.usageLimit ?? legacy.usageLimit ?? legacy.maxUsage ?? 0,
    perCustomerLimit: canonical.perCustomerLimit ?? legacy.perCustomerLimit ?? 0,
    productIds: value.productIds ?? [],
    categoryIds: value.categoryIds ?? [],
    startsAt: toIsoOrNull(canonical.startsAt ?? legacy.startsAt ?? legacy.startDate),
    endsAt: toIsoOrNull(canonical.endsAt ?? legacy.endsAt ?? legacy.endDate),
    status: value.status ?? "active",
  };
}).superRefine((value, context) => {
  if (value.discountType === "percentage" && (value.percentOffBps < 1 || value.percentOffBps > 10_000)) {
    context.addIssue({ code: "custom", path: ["percentOffBps"], message: "Percentage discount must be between 0.01% and 100%" });
  }
  if (value.discountType === "fixed" && value.amountOffMinor < 1) {
    context.addIssue({ code: "custom", path: ["amountOffMinor"], message: "Fixed discount must be greater than zero" });
  }
  if (value.startsAt && value.endsAt && Date.parse(value.endsAt) <= Date.parse(value.startsAt)) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: "The end date must be after the start date" });
  }
  if (new Set(value.productIds).size !== value.productIds.length) context.addIssue({ code: "custom", path: ["productIds"], message: "Duplicate product selected" });
  if (new Set(value.categoryIds).size !== value.categoryIds.length) context.addIssue({ code: "custom", path: ["categoryIds"], message: "Duplicate category selected" });
});

export type CouponWrite = z.infer<typeof couponWriteSchema>;

type CouponRecord = CouponWrite & {
  id: string;
  normalizedCode: string;
  usageCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

function iso(value: unknown): string | null {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === "string" && value) return value;
  return null;
}

function normalizeRecord(id: string, raw: Record<string, unknown>): CouponRecord {
  const legacyType = raw.discountType === "percent" ? "percentage" : raw.discountType === "fixed" ? "fixed" : raw.discountType === "percentage" ? "percentage" : "percentage";
  const rawPercent = typeof raw.percentOffBps === "number" ? raw.percentOffBps : raw.discountType === "percent" && typeof raw.discountValue === "number" ? raw.discountValue : 0;
  const rawFixed = typeof raw.amountOffMinor === "number" ? raw.amountOffMinor : raw.discountType === "fixed" && typeof raw.discountValue === "number" ? raw.discountValue : 0;
  const code = String(raw.code ?? "").trim().toUpperCase();
  const startsAt = iso(raw.startsAt) ?? iso(raw.startDate);
  const endsAt = iso(raw.endsAt) ?? iso(raw.endDate);
  return {
    id,
    code,
    normalizedCode: String(raw.normalizedCode ?? code).toUpperCase(),
    description: typeof raw.description === "string" ? raw.description : "",
    discountType: legacyType,
    percentOffBps: Number.isInteger(rawPercent) ? Math.max(0, Math.min(10_000, rawPercent)) : 0,
    amountOffMinor: Number.isInteger(rawFixed) ? Math.max(0, rawFixed) : 0,
    minimumOrderMinor: typeof raw.minimumOrderMinor === "number" ? raw.minimumOrderMinor : typeof raw.minOrderMinor === "number" ? raw.minOrderMinor : 0,
    maximumDiscountMinor: typeof raw.maximumDiscountMinor === "number" ? raw.maximumDiscountMinor : 0,
    usageLimit: typeof raw.usageLimit === "number" ? raw.usageLimit : typeof raw.maxUsage === "number" ? raw.maxUsage : 0,
    perCustomerLimit: typeof raw.perCustomerLimit === "number" ? raw.perCustomerLimit : 0,
    productIds: Array.isArray(raw.productIds) ? raw.productIds.map(String) : [],
    categoryIds: Array.isArray(raw.categoryIds) ? raw.categoryIds.map(String) : [],
    startsAt,
    endsAt,
    status: raw.status === "inactive" || raw.status === "archived" ? raw.status : "active",
    usageCount: typeof raw.usageCount === "number" && raw.usageCount >= 0 ? raw.usageCount : 0,
    createdAt: iso(raw.createdAt),
    updatedAt: iso(raw.updatedAt),
  };
}

export async function listCoupons(options: { limit: number; cursor?: string; status?: string }) {
  const filters = options.status && (couponStatuses as readonly string[]).includes(options.status)
    ? [{ field: "status", operator: "==" as const, value: options.status }]
    : [];
  const db = getDatabase();
  const page = await queryPage(db.collection("coupons"), z.record(z.string(), z.unknown()), {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => normalizeRecord(id, data as Record<string, unknown>)),
    nextCursor: page.nextCursor,
  };
}

export async function getCoupon(id: string) {
  const snap = await getDatabase().collection("coupons").doc(id).get();
  if (!snap.exists) throw new AppError("NOT_FOUND", "Coupon not found", 404);
  return normalizeRecord(id, snap.data() as Record<string, unknown>);
}

async function validateCouponEligibilityReferences(input: CouponWrite) {
  const db = getDatabase();
  if (input.productIds.length > 0) {
    const snaps = await db.getAll(...input.productIds.map((id) => db.collection("products").doc(id)));
    for (const snap of snaps) if (!snap.exists) throw new AppError("VALIDATION_ERROR", `Product ${snap.id} was not found`, 422);
  }
  if (input.categoryIds.length > 0) {
    const snaps = await db.getAll(...input.categoryIds.map((id) => db.collection("categories").doc(id)));
    for (const snap of snaps) if (!snap.exists) throw new AppError("VALIDATION_ERROR", `Category ${snap.id} was not found`, 422);
  }
}

function canonicalCouponFields(parsed: CouponWrite) {
  return {
    code: parsed.code,
    normalizedCode: parsed.code,
    description: parsed.description,
    discountType: parsed.discountType,
    percentOffBps: parsed.discountType === "percentage" ? parsed.percentOffBps : 0,
    amountOffMinor: parsed.discountType === "fixed" ? parsed.amountOffMinor : 0,
    minimumOrderMinor: parsed.minimumOrderMinor,
    maximumDiscountMinor: parsed.maximumDiscountMinor,
    usageLimit: parsed.usageLimit,
    perCustomerLimit: parsed.perCustomerLimit,
    productIds: parsed.productIds,
    categoryIds: parsed.categoryIds,
    startsAt: parsed.startsAt,
    endsAt: parsed.endsAt,
    status: parsed.status,
  };
}

export async function createCoupon(actor: CurrentAdmin, input: unknown, requestId: string) {
  const parsed = couponWriteSchema.parse(input);
  await validateCouponEligibilityReferences(parsed);
  const db = getDatabase();
  const ref = db.collection("coupons").doc();
  const fields = canonicalCouponFields(parsed);
  await db.runTransaction(async (tx) => {
    await createWithUniqueKey(tx, {
      resource: ref,
      schema: z.record(z.string(), z.unknown()),
      input: { ...fields, usageCount: 0 },
      claim: { namespace: "coupon-code", value: parsed.code, ownerCollection: "coupons", ownerId: ref.id, actorId: actor.uid },
    });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: "coupon.created", resourceType: "coupon", resourceId: ref.id, requestId, changeSummary: { changedFields: Object.keys(fields) }, metadata: { code: parsed.code } });
  });
  return getCoupon(ref.id);
}

export async function updateCoupon(actor: CurrentAdmin, id: string, input: unknown, requestId: string) {
  const parsed = couponWriteSchema.parse(input);
  await validateCouponEligibilityReferences(parsed);
  const db = getDatabase();
  const ref = db.collection("coupons").doc(id);
  const fields = canonicalCouponFields(parsed);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new AppError("NOT_FOUND", "Coupon not found", 404);
    const current = normalizeRecord(id, snap.data() as Record<string, unknown>);
    if (current.status === "archived") throw new AppError("CONFLICT", "Archived coupons cannot be edited", 409);
    const codeChanged = current.code !== parsed.code;
    await replaceUniqueKeys(tx, {
      claims: codeChanged ? [{ namespace: "coupon-code", value: parsed.code, ownerCollection: "coupons", ownerId: id, actorId: actor.uid }] : [],
      releases: codeChanged ? [{ claim: { namespace: "coupon-code", value: current.code, ownerCollection: "coupons", ownerId: id, actorId: actor.uid }, ignoreMissing: true }] : [],
    });
    tx.update(ref, {
      ...fields,
      ...(codeChanged ? { codeNormalized: parsed.code, startDate: FieldValue.delete(), endDate: FieldValue.delete(), discountValue: FieldValue.delete(), minOrderMinor: FieldValue.delete(), maxUsage: FieldValue.delete() } : {}),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: actor.uid,
    });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: "coupon.updated", resourceType: "coupon", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(fields) }, metadata: {} });
  });
  return getCoupon(id);
}

export async function archiveCoupon(actor: CurrentAdmin, id: string, requestId: string) {
  const db = getDatabase();
  const ref = db.collection("coupons").doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new AppError("NOT_FOUND", "Coupon not found", 404);
    const current = normalizeRecord(id, snap.data() as Record<string, unknown>);
    if (current.status === "archived") return;
    await releaseUniqueKey(tx, { namespace: "coupon-code", value: current.code, ownerCollection: "coupons", ownerId: id, actorId: actor.uid }, "archived");
    tx.update(ref, { status: "archived", updatedAt: FieldValue.serverTimestamp(), updatedBy: actor.uid });
    appendAuditLog(tx, { actorId: actor.uid, actorType: "admin", action: "coupon.archived", resourceType: "coupon", resourceId: id, requestId, changeSummary: { changedFields: ["status"] }, metadata: {} });
  });
}

export async function findCouponByCode(code: string): Promise<CouponRecord | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const db = getDatabase();
  const normalizedSnap = await db.collection("coupons").where("normalizedCode", "==", normalized).limit(1).get();
  if (!normalizedSnap.empty) {
    const doc = normalizedSnap.docs[0];
    return normalizeRecord(doc.id, doc.data() as Record<string, unknown>);
  }
  const legacySnap = await db.collection("coupons").where("code", "==", normalized).limit(1).get();
  if (!legacySnap.empty) {
    const doc = legacySnap.docs[0];
    return normalizeRecord(doc.id, doc.data() as Record<string, unknown>);
  }
  const all = await db.collection("coupons").limit(200).get();
  const match = all.docs.find((doc) => String(doc.data().code ?? "").trim().toUpperCase() === normalized);
  return match ? normalizeRecord(match.id, match.data() as Record<string, unknown>) : null;
}

export interface CouponLine {
  productId: string;
  categoryIds?: readonly string[];
  lineTotalMinor: number;
}

export interface CouponValidationInput {
  subtotalMinor?: number;
  items?: readonly CouponLine[];
  customerEmail?: string | null;
}

export interface CouponValidationResult {
  valid: boolean;
  code: string | null;
  couponId: string | null;
  discountType: "percentage" | "fixed";
  percentOffBps: number;
  amountOffMinor: number;
  discountValue: number;
  discountAmount: number;
  discountMinor: number;
  message: string;
}

function invalidCoupon(code: string | null, message: string, record?: CouponRecord): CouponValidationResult {
  const discountType: "percentage" | "fixed" = record?.discountType === "fixed" ? "fixed" : "percentage";
  const percentOffBps = record?.percentOffBps ?? 0;
  const amountOffMinor = record?.amountOffMinor ?? 0;
  return {
    valid: false,
    code: record?.code ?? (code ? code.toUpperCase() : null),
    couponId: record?.id ?? null,
    discountType,
    percentOffBps,
    amountOffMinor,
    discountValue: discountType === "percentage" ? percentOffBps : amountOffMinor,
    discountAmount: 0,
    discountMinor: 0,
    message,
  };
}

export async function validateCoupon(code: string, input: number | CouponValidationInput): Promise<CouponValidationResult> {
  const record = await findCouponByCode(code);
  if (!record) return invalidCoupon(code, "Coupon code not found");
  const now = Date.now();
  if (record.status !== "active") return invalidCoupon(code, "This coupon is no longer active", record);
  if (record.startsAt && Date.parse(record.startsAt) > now) return invalidCoupon(code, "This coupon is not yet valid", record);
  if (record.endsAt && Date.parse(record.endsAt) < now) return invalidCoupon(code, "This coupon has expired", record);
  if (record.usageLimit > 0 && record.usageCount >= record.usageLimit) return invalidCoupon(code, "This coupon has reached its usage limit", record);

  const options: CouponValidationInput = typeof input === "number" ? { subtotalMinor: input } : input;
  const items = options.items ?? [];
  const subtotal = options.subtotalMinor ?? items.reduce((total, item) => total + item.lineTotalMinor, 0);
  if (record.minimumOrderMinor > 0 && subtotal < record.minimumOrderMinor) {
    return invalidCoupon(code, `Minimum order of ${(record.minimumOrderMinor / 100).toFixed(2)} required`, record);
  }

  if (record.perCustomerLimit > 0 && options.customerEmail) {
    const customerKey = options.customerEmail.trim().toLowerCase();
    const usedSnap = await getDatabase().collection("couponRedemptions")
      .where("couponId", "==", record.id)
      .where("customerKey", "==", customerKey)
      .limit(record.perCustomerLimit)
      .get();
    if (usedSnap.size >= record.perCustomerLimit) {
      return invalidCoupon(code, "You have reached the usage limit for this coupon", record);
    }
  }

  const restricted = record.productIds.length > 0 || record.categoryIds.length > 0;
  let eligibleSubtotal = subtotal;
  if (restricted && items.length > 0) {
    eligibleSubtotal = items.reduce((total, item) => {
      const matchesProduct = record.productIds.includes(item.productId);
      const matchesCategory = (item.categoryIds ?? []).some((categoryId) => record.categoryIds.includes(categoryId));
      return matchesProduct || matchesCategory ? total + item.lineTotalMinor : total;
    }, 0);
    if (eligibleSubtotal <= 0) return invalidCoupon(code, "This coupon does not apply to the items in your cart", record);
  }

  let discount = record.discountType === "percentage"
    ? Math.round(eligibleSubtotal * record.percentOffBps / 10_000)
    : Math.min(record.amountOffMinor, eligibleSubtotal);
  if (record.maximumDiscountMinor > 0) discount = Math.min(discount, record.maximumDiscountMinor);
  discount = Math.max(0, Math.min(discount, eligibleSubtotal));

  const discountType: "percentage" | "fixed" = record.discountType === "fixed" ? "fixed" : "percentage";
  return {
    valid: true,
    code: record.code,
    couponId: record.id,
    discountType,
    percentOffBps: record.percentOffBps,
    amountOffMinor: record.amountOffMinor,
    discountValue: discountType === "percentage" ? record.percentOffBps : record.amountOffMinor,
    discountAmount: discount,
    discountMinor: discount,
    message: "Coupon applied successfully",
  };
}