import "server-only";
import { Timestamp, type DocumentData, type Query } from "firebase-admin/firestore";
import { getDatabase } from "@/server/db/firestore";
import { listAuditLogs } from "@/server/services/audit-queries";

export interface DashboardRange { from?: string; to?: string }

export interface DashboardOrderRow {
  id: string;
  number: string;
  status: string;
  paymentStatus: string;
  totalMinor: number;
  currency: string;
  customerName: string | null;
  createdAt: string | null;
}

export interface DashboardProductRow {
  id: string;
  name: string;
  quantity: number;
  revenueMinor: number;
  currency: string;
}

export interface DashboardActivityRow {
  id: string;
  action: string;
  resourceType: string;
  actorId: string;
  timestamp: string;
}

export interface DashboardMetrics {
  currency: string;
  range: { from: string; to: string; days: number };
  products: number;
  customers: number;
  orders: number;
  revenueMinor: number;
  paidOrderCount: number;
  pendingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  processingOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  lowStockCount: number;
  outOfStockCount: number;
  recentOrders: DashboardOrderRow[];
  statusBreakdown: { status: string; count: number }[];
  salesSeries: { date: string; revenueMinor: number; orders: number }[];
  topProducts: DashboardProductRow[];
  activity: DashboardActivityRow[];
  dataWindowOrders: number;
}

function startOfDay(date: Date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function resolveRange(options: DashboardRange) {
  const now = new Date();
  const fallbackFrom = startOfDay(new Date(now.getTime() - 29 * 86_400_000));
  const from = options.from ? new Date(options.from) : fallbackFrom;
  const to = options.to ? new Date(options.to) : now;
  const safeFrom = Number.isNaN(from.getTime()) ? fallbackFrom : from;
  const safeTo = Number.isNaN(to.getTime()) ? now : to;
  const days = Math.max(1, Math.min(366, Math.round((startOfDay(safeTo).getTime() - startOfDay(safeFrom).getTime()) / 86_400_000) + 1));
  return { from: safeFrom, to: safeTo, days };
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === "string") { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? null : parsed; }
  return null;
}

function money(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

async function count(query: Query<DocumentData>) {
  const snapshot = await query.count().get();
  return snapshot.data().count;
}

export async function getDashboardMetrics(options: DashboardRange = {}, includeActivity = false): Promise<DashboardMetrics> {
  const db = getDatabase();
  const range = resolveRange(options);
  const fromTimestamp = Timestamp.fromDate(startOfDay(range.from));
  const toTimestamp = Timestamp.fromDate(new Date(range.to.getTime() + 86_400_000 - 1));

  const statuses = ["pending", "confirmed", "processing", "shipped", "delivered", "completed", "cancelled"] as const;

  const [productsCount, customersCount, ordersCount, statusCounts, recentSnapshot, rangeSnapshot, lowStockSnapshot, settingsSnapshot, activity] = await Promise.all([
    count(db.collection("products")),
    count(db.collection("customerProfiles")),
    count(db.collection("orders")),
    Promise.all(statuses.map((status) => count(db.collection("orders").where("status", "==", status)))),
    db.collection("orders").orderBy("createdAt", "desc").limit(8).get(),
    db.collection("orders").where("createdAt", ">=", fromTimestamp).where("createdAt", "<=", toTimestamp).orderBy("createdAt", "desc").limit(500).get(),
    db.collection("inventory").orderBy("updatedAt", "desc").limit(400).get(),
    db.collection("settings").doc("store").get(),
    includeActivity ? listAuditLogs({ limit: 6 }).catch(() => ({ items: [], nextCursor: null })) : Promise.resolve({ items: [], nextCursor: null }),
  ]);

  const currency = settingsSnapshot.exists && typeof settingsSnapshot.data()?.defaultCurrency === "string"
    ? String(settingsSnapshot.data()?.defaultCurrency)
    : "INR";

  const statusBreakdown = statuses.map((status, index) => ({ status, count: statusCounts[index] }));

  const rangeOrders = rangeSnapshot.docs.map((document) => {
    const data = document.data();
    return {
      id: document.id,
      status: text(data.status) || "pending",
      paymentStatus: text(data.paymentStatus),
      totalMinor: money(data.totalMinor),
      currency: text(data.currency) || currency,
      createdAt: toDate(data.createdAt),
      customerName: text(data.customerName) || text(data?.shippingAddress?.fullName) || null,
      items: Array.isArray(data.items) ? data.items : [],
    };
  });

  const paidOrders = rangeOrders.filter((order) => order.paymentStatus === "paid" || order.status === "completed");
  const revenueMinor = paidOrders.reduce((total, order) => total + order.totalMinor, 0);

  const seriesMap = new Map<string, { revenueMinor: number; orders: number }>();
  for (let offset = 0; offset < range.days; offset += 1) {
    const day = new Date(startOfDay(range.from).getTime() + offset * 86_400_000);
    seriesMap.set(day.toISOString().slice(0, 10), { revenueMinor: 0, orders: 0 });
  }
  for (const order of rangeOrders) {
    if (!order.createdAt) continue;
    const key = order.createdAt.toISOString().slice(0, 10);
    const entry = seriesMap.get(key);
    if (!entry) continue;
    entry.orders += 1;
    if (order.paymentStatus === "paid" || order.status === "completed") entry.revenueMinor += order.totalMinor;
  }
  const salesSeries = [...seriesMap.entries()].map(([date, value]) => ({ date, ...value }));

  const productMap = new Map<string, DashboardProductRow>();
  for (const order of rangeOrders) {
    for (const rawItem of order.items as unknown[]) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const id = text(item.productId) || text(item.id);
      if (!id) continue;
      const quantity = typeof item.quantity === "number" ? item.quantity : 1;
      const lineTotal = money(item.lineTotalMinor) || money(item.unitPriceMinor) * quantity;
      const current = productMap.get(id) ?? { id, name: text(item.name) || "Unnamed product", quantity: 0, revenueMinor: 0, currency: text(item.currency) || currency };
      current.quantity += quantity;
      current.revenueMinor += lineTotal;
      productMap.set(id, current);
    }
  }
  const topProducts = [...productMap.values()].sort((a, b) => b.revenueMinor - a.revenueMinor || b.quantity - a.quantity).slice(0, 5);

  let lowStockCount = 0;
  let outOfStockCount = 0;
  for (const document of lowStockSnapshot.docs) {
    const data = document.data();
    const onHand = typeof data.onHandQuantity === "number" ? data.onHandQuantity : 0;
    const reserved = typeof data.reservedQuantity === "number" ? data.reservedQuantity : 0;
    const threshold = typeof data.lowStockThreshold === "number" ? data.lowStockThreshold : 0;
    const available = onHand - reserved;
    if (available <= 0) outOfStockCount += 1;
    if (available <= threshold) lowStockCount += 1;
  }

  const recentOrders: DashboardOrderRow[] = recentSnapshot.docs.map((document) => {
    const data = document.data();
    return {
      id: document.id,
      number: text(data.orderNumber) || document.id.slice(0, 8).toUpperCase(),
      status: text(data.status) || "pending",
      paymentStatus: text(data.paymentStatus) || "pending",
      totalMinor: money(data.totalMinor),
      currency: text(data.currency) || currency,
      customerName: text(data.customerName) || text(data?.shippingAddress?.fullName) || null,
      createdAt: toDate(data.createdAt)?.toISOString() ?? null,
    };
  });

  return {
    currency,
    range: { from: range.from.toISOString(), to: range.to.toISOString(), days: range.days },
    products: productsCount,
    customers: customersCount,
    orders: ordersCount,
    revenueMinor,
    paidOrderCount: paidOrders.length,
    pendingOrders: statusBreakdown.find((item) => item.status === "pending")?.count ?? 0,
    completedOrders: statusBreakdown.find((item) => item.status === "completed")?.count ?? 0,
    cancelledOrders: statusBreakdown.find((item) => item.status === "cancelled")?.count ?? 0,
    processingOrders: statusBreakdown.find((item) => item.status === "processing")?.count ?? 0,
    shippedOrders: statusBreakdown.find((item) => item.status === "shipped")?.count ?? 0,
    deliveredOrders: statusBreakdown.find((item) => item.status === "delivered")?.count ?? 0,
    lowStockCount,
    outOfStockCount,
    recentOrders,
    statusBreakdown,
    salesSeries,
    topProducts,
    activity: activity.items.map((item) => ({ id: item.id, action: item.action, resourceType: item.resourceType, actorId: item.actorId, timestamp: item.timestamp })),
    dataWindowOrders: rangeSnapshot.size,
  };
}
