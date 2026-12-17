import "server-only";
import { z } from "zod";
import { firestoreTimestampSchema } from "@/server/db/schemas/common";
import { currencyCodeSchema, minorUnitsSchema } from "@/server/db/schemas/money";

export const shippingZoneStatuses = ["active", "inactive", "archived"] as const;
export const shippingRateMethods = ["flat", "free", "weight_based"] as const;
export const shipmentStatuses = ["pending", "label_created", "in_transit", "out_for_delivery", "delivered", "failed", "returned"] as const;

export const shippingZoneWriteSchema = z.object({
  name: z.string().trim().min(1).max(120),
  regions: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  countries: z.array(z.string().trim().min(2).max(2)).max(100).default([]),
  status: z.enum(shippingZoneStatuses).default("active"),
}).strict();

export const shippingZoneUpdateSchema = shippingZoneWriteSchema;

export const shippingRateBaseSchema = z.object({
  zoneId: z.string().min(1).max(150),
  name: z.string().trim().min(1).max(120),
  method: z.enum(shippingRateMethods).default("flat"),
  amountMinor: minorUnitsSchema.default(0),
  currency: currencyCodeSchema.default("INR"),
  minWeightGrams: z.number().int().min(0).max(10_000_000).default(0),
  maxWeightGrams: z.number().int().min(0).max(10_000_000).nullable().default(null),
  freeAboveMinor: minorUnitsSchema.nullable().default(null),
  status: z.enum(shippingZoneStatuses).default("active"),
}).strict();
export const shippingRateWriteSchema = shippingRateBaseSchema.superRefine((rate, context) => {
  if (rate.maxWeightGrams !== null && rate.maxWeightGrams < rate.minWeightGrams) context.addIssue({ code: "custom", path: ["maxWeightGrams"], message: "Maximum weight must be greater than the minimum" });
  if (rate.method === "free" && rate.amountMinor !== 0) context.addIssue({ code: "custom", path: ["amountMinor"], message: "Free shipping rates must have a zero amount" });
});

export const shipmentDocumentSchema = z.object({
  orderId: z.string().max(150).nullable().default(null),
  orderNumber: z.string().max(60).default(""),
  carrier: z.string().max(120).default(""),
  trackingNumber: z.string().max(200).default(""),
  status: z.enum(shipmentStatuses).default("pending"),
  shippedAt: firestoreTimestampSchema.nullable().default(null),
  deliveredAt: firestoreTimestampSchema.nullable().default(null),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
}).passthrough();
