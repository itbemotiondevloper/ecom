import "server-only";
import { AggregateField, Timestamp, type DocumentData, type Query } from "firebase-admin/firestore";
import { z } from "zod";
import { getDatabase } from "@/server/db/firestore";
import { getDashboardMetrics } from "@/server/services/dashboard";
import { getPaymentSummary } from "@/server/services/payments";
import { getStoreCurrency } from "@/server/services/store-settings";
import { paymentStatuses } from "@/server/db/schemas/enums";

export const reportRangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
}).strip(); // strip unknown params (e.g. limit from generic test scripts)

export type ReportRange = z.infer<typeof reportRangeSchema>;

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function resolveRange(input: ReportRange) {
  const now = new Date();
  const fallbackFrom = startOfDay(new Date(now.getTime() - 29 * 86_400_000));
  const parsedFrom = input.from ? new Date(`${input.from}T00:00:00`) : fallbackFrom;
  const parsedTo = input.to ? new Date(`${input.to}T23:59:59.999`) : now;
  const from = Number.isNaN(parsedFrom.getTime()) ? fallbackFrom : parsedFrom;
  const to = Number.isNaN(parsedTo.getTime()) ? now : parsedTo;
  if (from.getTime() > to.getTime()) throw new Error("The report start date must be before the end date");
  const days = Math.max(1, Math.min(366, Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000) + 1));
  return { from, to, days, fromTimestamp: Timestamp.fromDate(startOfDay(from)), toTimestamp: Timestamp.fromDate(new Date(startOfDay(to).getTime() + 86_400_000 - 1)) };
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === "string") { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? null : parsed; }
  return null;
}

function money(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

async function aggregateCount(query: Query<DocumentData>) {
  try {
    const snapshot = await query.count().get();
    return snapshot.data().count;
  } catch {
    return 0;
  }
}

async function aggregateSum(query: Query<DocumentData>, field: string) {
  try {
    const snapshot = await query.aggregate({ total: AggregateField.sum(field) }).get();
    return snapshot.data().total ?? 0;
  } catch {
    return 0;
  }
}

export async function getReports(input: ReportRange) {
  const range = resolveRange(input);
  const db = getDatabase();
  const currency = await getStoreCurrency();
  const orders = db.collection("orders");

  const [
    dashboard,
    payments,
    ordersCount,
    cancelledCount,
    paidRevenue,
    cancelledRevenue,
    grossRevenue,
    customersCount,
    newCustomers,
    paymentCounts,
    rangeSnapshot,
    inventorySnapshot,
  ] = await Promise.all([
    getDashboardMetrics({ from: range.from.toISOString(), to: range.to.toISOString() }),
    getPaymentSummary(),
    aggregateCount(orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp)),
    aggregateCount(orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp).where("status", "==", "cancelled")),
    aggregateSum(orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp).where("paymentStatus", "==", "paid"), "totalMinor"),
    aggregateSum(orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp).where("status", "==", "cancelled"), "totalMinor"),
    aggregateSum(orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp), "totalMinor"),
    aggregateCount(db.collection("customerProfiles")),
    aggregateCount(db.collection("customerProfiles").where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp)),
    Promise.all(paymentStatuses.map(async (status) => ({ status, count: await aggregateCount(orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp).where("paymentStatus", "==", status)) }))),
    orders.where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp).orderBy("createdAt", "desc").limit(2000).get(),
    db.collection("inventory").orderBy("updatedAt", "desc").limit(500).get(),
  ]);

  const seriesMap = new Map<string, { revenueMinor: number; orders: number }>();
  for (let offset = 0; offset < range.days; offset += 1) {
    const key = new Date(startOfDay(range.from).getTime() + offset * 86_400_000).toISOString().slice(0, 10);
    seriesMap.set(key, { revenueMinor: 0, orders: 0 });
  }
  const productMap = new Map<string, { id: string; name: string; quantity: number; revenueMinor: number; currency: string }>();
  for (const document of rangeSnapshot.docs) {
    const data = document.data();
    const createdAt = toDate(data.createdAt);
    const paid = data.paymentStatus === "paid" || data.status === "completed";
    if (createdAt) {
      const entry = seriesMap.get(createdAt.toISOString().slice(0, 10));
      if (entry) { entry.orders += 1; if (paid) entry.revenueMinor += money(data.totalMinor); }
    }
    if (data.status === "cancelled") continue;
    for (const rawItem of Array.isArray(data.items) ? data.items : []) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const id = text(item.productId) || text(item.id);
      if (!id) continue;
      const quantity = typeof item.quantity === "number" ? item.quantity : 1;
      const current = productMap.get(id) ?? { id, name: text(item.name) || "Unnamed product", quantity: 0, revenueMinor: 0, currency: text(item.currency) || currency };
      current.quantity += quantity;
      current.revenueMinor += money(item.lineTotalMinor) || money(item.unitPriceMinor) * quantity;
      productMap.set(id, current);
    }
  }

  let lowStock = 0;
  let outOfStock = 0;
  let trackedUnits = 0;
  for (const document of inventorySnapshot.docs) {
    const data = document.data();
    const onHand = typeof data.onHandQuantity === "number" ? data.onHandQuantity : 0;
    const reserved = typeof data.reservedQuantity === "number" ? data.reservedQuantity : 0;
    const threshold = typeof data.lowStockThreshold === "number" ? data.lowStockThreshold : 0;
    const available = onHand - reserved;
    trackedUnits += onHand;
    if (available <= 0) outOfStock += 1;
    if (available <= threshold) lowStock += 1;
  }

  return {
    currency,
    range: { from: range.from.toISOString(), to: range.to.toISOString(), days: range.days },
    sales: {
      orders: ordersCount,
      cancelled: cancelledCount,
      paidRevenueMinor: paidRevenue,
      cancelledValueMinor: cancelledRevenue,
      grossRevenueMinor: grossRevenue,
      averageOrderValueMinor: ordersCount > 0 ? Math.round(grossRevenue / ordersCount) : 0,
      series: [...seriesMap.entries()].map(([date, value]) => ({ date, ...value })),
      topProducts: [...productMap.values()].sort((a, b) => b.revenueMinor - a.revenueMinor).slice(0, 8),
      paymentBreakdown: paymentCounts.filter((entry) => entry.count > 0),
      windowOrders: rangeSnapshot.size,
      truncated: rangeSnapshot.size >= 2000,
      dashboard,
    },
    payments,
    customers: { total: customersCount, newInRange: newCustomers },
    inventory: { records: inventorySnapshot.size, lowStock, outOfStock, trackedUnits, window: inventorySnapshot.size >= 500 },
  };
}

function csvCell(value: unknown) {
  const raw = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(raw) ? `"${raw.replaceAll("\"", "\"\"")}"` : raw;
}

function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]) {
  return [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))].join("\r\n");
}

export async function exportOrdersCsv(input: ReportRange) {
  const range = resolveRange(input);
  const snapshot = await getDatabase().collection("orders")
    .where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp)
    .orderBy("createdAt", "desc").limit(5000).get();
  const rows = snapshot.docs.map((document) => {
    const data = document.data();
    return [
      text(data.orderNumber) || document.id,
      text(data.customerName) || text((data.shippingAddress as Record<string, unknown> | undefined)?.fullName),
      text(data.customerEmail),
      text(data.status),
      text(data.paymentStatus),
      money(data.totalMinor) / 100,
      text(data.currency) || "INR",
      toDate(data.createdAt)?.toISOString() ?? "",
    ];
  });
  return { csv: toCsv(["Order", "Customer", "Email", "Status", "Payment status", "Total", "Currency", "Placed at"], rows), count: rows.length, range };
}

export async function exportCustomersCsv(input: ReportRange) {
  const range = resolveRange(input);
  const snapshot = await getDatabase().collection("customerProfiles")
    .where("createdAt", ">=", range.fromTimestamp).where("createdAt", "<=", range.toTimestamp)
    .orderBy("createdAt", "desc").limit(5000).get();
  const rows = snapshot.docs.map((document) => {
    const data = document.data();
    return [
      text(data.displayName),
      text(data.email),
      text(data.phone),
      text(data.status),
      Array.isArray(data.tags) ? data.tags.join("; ") : "",
      data.marketingOptIn === true ? "yes" : "no",
      toDate(data.createdAt)?.toISOString() ?? "",
    ];
  });
  return { csv: toCsv(["Name", "Email", "Phone", "Status", "Tags", "Marketing consent", "Joined at"], rows), count: rows.length, range };
}

export async function exportInventoryCsv() {
  const snapshot = await getDatabase().collection("inventory").orderBy("updatedAt", "desc").limit(5000).get();
  const rows = snapshot.docs.map((document) => {
    const data = document.data();
    const onHand = money(data.onHandQuantity);
    const reserved = money(data.reservedQuantity);
    const threshold = money(data.lowStockThreshold);
    const available = Math.max(0, onHand - reserved);
    return [document.id, text(data.warehouseId), text(data.variantId), onHand, reserved, available, threshold, available <= 0 ? "out_of_stock" : available <= threshold ? "low_stock" : "in_stock"];
  });
  return { csv: toCsv(["Inventory ID", "Warehouse", "Variant", "On hand", "Reserved", "Available", "Threshold", "State"], rows), count: rows.length };
}
