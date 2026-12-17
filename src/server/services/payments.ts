import "server-only";
import { AggregateField, type Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { paymentDocumentSchema, refundDocumentSchema, refundStatuses } from "@/server/db/schemas/payments";
import { paymentStatuses } from "@/server/db/schemas/enums";
import { getServerEnv } from "@/config/env";

export const paymentListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  status: z.enum(paymentStatuses).optional(),
}).strict();

export const refundListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(1200).optional(),
  status: z.enum(refundStatuses).optional(),
}).strict();

function iso(value: Timestamp | null | undefined) {
  return value ? value.toDate().toISOString() : null;
}

export function paymentGatewayStatus() {
  const env = getServerEnv();
  return {
    provider: "razorpay",
    configured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
    webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
    instructions: "Add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET to the server environment to enable live gateway payments, refunds and webhook verification. Stored payment records remain visible without it.",
    testMode: env.NODE_ENV !== "production",
  };
}

export async function listPayments(options: z.infer<typeof paymentListQuerySchema>) {
  const filters = options.status ? [{ field: "status", operator: "==" as const, value: options.status }] : [];
  const page = await queryPage(getDatabase().collection("payments"), paymentDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id,
      orderId: data.orderId,
      orderNumber: data.orderNumber,
      provider: data.provider || "—",
      method: data.method,
      status: data.status,
      amountMinor: data.amountMinor,
      currency: data.currency,
      providerPaymentId: data.providerPaymentId,
      failureReason: data.failureReason,
      createdAt: iso(data.createdAt),
    })),
    nextCursor: page.nextCursor,
  };
}

export async function getPaymentSummary() {
  try {
    const collection = getDatabase().collection("payments");
    const [total, byStatus] = await Promise.all([
      collection.aggregate({ count: AggregateField.count(), amount: AggregateField.sum("amountMinor") }).get(),
      Promise.all(paymentStatuses.map(async (status) => {
        try {
          const snapshot = await collection.where("status", "==", status).aggregate({ count: AggregateField.count(), amount: AggregateField.sum("amountMinor") }).get();
          const data = snapshot.data();
          return { status, count: data.count, amountMinor: data.amount ?? 0 };
        } catch {
          return { status, count: 0, amountMinor: 0 };
        }
      })),
    ]);
    const totalData = total.data();
    return {
      totalCount: totalData.count,
      totalAmountMinor: totalData.amount ?? 0,
      byStatus: byStatus.filter((entry) => entry.count > 0 || ["paid", "pending", "failed", "refunded"].includes(entry.status)),
    };
  } catch {
    return { totalCount: 0, totalAmountMinor: 0, byStatus: [] };
  }
}

export async function listRefunds(options: z.infer<typeof refundListQuerySchema>) {
  const filters = options.status ? [{ field: "status", operator: "==" as const, value: options.status }] : [];
  const page = await queryPage(getDatabase().collection("refunds"), refundDocumentSchema, {
    limit: options.limit,
    cursor: options.cursor,
    sortField: "createdAt",
    direction: "desc",
    allowedSortFields: ["createdAt"],
    allowedFilters: ["status"],
    filters,
  });
  return {
    items: page.items.map(({ id, data }) => ({
      id,
      paymentId: data.paymentId,
      orderId: data.orderId,
      orderNumber: data.orderNumber,
      amountMinor: data.amountMinor,
      currency: data.currency,
      status: data.status,
      reason: data.reason,
      providerRefundId: data.providerRefundId,
      createdAt: iso(data.createdAt),
    })),
    nextCursor: page.nextCursor,
  };
}
