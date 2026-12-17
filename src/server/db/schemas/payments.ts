import "server-only";
import { z } from "zod";
import { firestoreTimestampSchema } from "@/server/db/schemas/common";
import { paymentMethods, paymentStatuses } from "@/server/db/schemas/enums";
import { currencyCodeSchema, minorUnitsSchema } from "@/server/db/schemas/money";

export const refundStatuses = ["requested", "approved", "rejected", "processed", "failed"] as const;

export const paymentDocumentSchema = z.object({
  orderId: z.string().max(150).nullable().default(null),
  orderNumber: z.string().max(60).default(""),
  provider: z.string().max(40).default(""),
  method: z.enum(paymentMethods).nullable().default(null),
  status: z.enum(paymentStatuses).default("pending"),
  amountMinor: minorUnitsSchema.default(0),
  currency: currencyCodeSchema.default("INR"),
  providerPaymentId: z.string().max(200).default(""),
  failureReason: z.string().max(500).default(""),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
}).passthrough();

export const refundDocumentSchema = z.object({
  paymentId: z.string().max(150).nullable().default(null),
  orderId: z.string().max(150).nullable().default(null),
  orderNumber: z.string().max(60).default(""),
  amountMinor: minorUnitsSchema.default(0),
  currency: currencyCodeSchema.default("INR"),
  status: z.enum(refundStatuses).default("requested"),
  reason: z.string().max(1000).default(""),
  providerRefundId: z.string().max(200).default(""),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
}).passthrough();
