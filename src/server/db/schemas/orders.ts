import "server-only";
import { z } from "zod";
import { firestoreTimestampSchema } from "@/server/db/schemas/common";
import { fulfillmentStatuses, orderStatuses, paymentMethods, paymentStatuses } from "@/server/db/schemas/enums";
import { currencyCodeSchema, minorUnitsSchema } from "@/server/db/schemas/money";

export const orderItemSchema = z.object({
  productId: z.string().max(150).default(""),
  variantId: z.string().max(150).default(""),
  sku: z.string().max(120).default(""),
  name: z.string().max(300).default(""),
  quantity: z.number().int().min(0).max(1_000_000).default(0),
  unitPriceMinor: minorUnitsSchema.default(0),
  lineTotalMinor: minorUnitsSchema.default(0),
  currency: currencyCodeSchema.default("INR"),
  imageUrl: z.string().max(2000).default(""),
});

export const orderAddressSchema = z.object({
  fullName: z.string().max(180).default(""),
  phone: z.string().max(40).default(""),
  line1: z.string().max(300).default(""),
  line2: z.string().max(300).default(""),
  city: z.string().max(120).default(""),
  state: z.string().max(120).default(""),
  postalCode: z.string().max(30).default(""),
  country: z.string().max(120).default(""),
});

export const orderDocumentSchema = z.object({
  orderNumber: z.string().max(60).default(""),
  customerId: z.string().max(150).nullable().default(null),
  customerEmail: z.string().max(254).default(""),
  customerName: z.string().max(180).default(""),
  status: z.enum(orderStatuses).default("pending"),
  paymentStatus: z.enum(paymentStatuses).default("pending"),
  fulfillmentStatus: z.enum(fulfillmentStatuses).default("unfulfilled"),
  paymentMethod: z.enum(paymentMethods).nullable().default(null),
  currency: currencyCodeSchema.default("INR"),
  subtotalMinor: minorUnitsSchema.default(0),
  discountMinor: minorUnitsSchema.default(0),
  shippingMinor: minorUnitsSchema.default(0),
  taxMinor: minorUnitsSchema.default(0),
  totalMinor: minorUnitsSchema.default(0),
  items: z.array(orderItemSchema).max(500).default([]),
  shippingAddress: orderAddressSchema.nullable().default(null),
  billingAddress: orderAddressSchema.nullable().default(null),
  couponCode: z.string().max(80).nullable().default(null),
  notes: z.string().max(2000).default(""),
  internalNotes: z.string().max(5000).default(""),
  cancelledReason: z.string().max(1000).nullable().default(null),
  schemaVersion: z.number().int().min(1).default(1),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: z.string().max(150).default("system"),
  updatedBy: z.string().max(150).default("system"),
  deletedAt: firestoreTimestampSchema.nullable().optional(),
  deletedBy: z.string().max(150).nullable().optional(),
}).passthrough(); // allow extra fields like requestId from storefront orders

export const orderEventWriteSchema = z.object({
  type: z.enum(["status_changed", "cancelled", "note_added"]),
  fromStatus: z.string().max(40).nullable().default(null),
  toStatus: z.string().max(40).nullable().default(null),
  note: z.string().max(2000).default(""),
  actorId: z.string().min(1).max(150),
});

export type OrderDocument = z.infer<typeof orderDocumentSchema>;
