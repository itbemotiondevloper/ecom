import { readFileSync } from "node:fs";
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS not set");
const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as ServiceAccount;
const projectId = serviceAccount.projectId ?? process.env.FIREBASE_PROJECT_ID ?? "";
if (!projectId || projectId === "demo-bemotion") throw new Error("Real project required");
initializeApp({ credential: cert(serviceAccount), projectId });
const db = getFirestore();
const actor = "seed-flows";
const ts = () => FieldValue.serverTimestamp();
const persisted = () => ({ schemaVersion: 1, createdAt: ts(), updatedAt: ts(), createdBy: actor, updatedBy: actor });

async function upsert(path: string, data: Record<string, unknown>): Promise<boolean> {
  const ref = db.doc(path);
  const snap = await ref.get();
  if (snap.exists) return false;
  await ref.create(data);
  return true;
}

const created: string[] = [];
const track = (path: string, did: boolean) => { if (did) created.push(path); };

// ── Shipping Zones ──────────────────────────────────────────
track("shippingZones/seed-zone-india", await upsert("shippingZones/seed-zone-india", { name: "India Standard", regions: ["Maharashtra","Delhi","Karnataka","Tamil Nadu","Gujarat","Rajasthan"], countries: ["IN"], status: "active", ...persisted() }));
track("shippingZones/seed-zone-express", await upsert("shippingZones/seed-zone-express", { name: "India Express", regions: ["All India"], countries: ["IN"], status: "active", ...persisted() }));
track("shippingZones/seed-zone-international", await upsert("shippingZones/seed-zone-international", { name: "International", regions: [], countries: ["US","GB","AE","AU","SG"], status: "active", ...persisted() }));

// ── Shipping Rates ──────────────────────────────────────────
track("shippingRates/seed-rate-standard", await upsert("shippingRates/seed-rate-standard", { zoneId: "seed-zone-india", name: "Standard Delivery (3-5 days)", method: "flat", amountMinor: 9900, currency: "INR", minWeightGrams: 0, maxWeightGrams: null, freeAboveMinor: 99900, status: "active", ...persisted() }));
track("shippingRates/seed-rate-express", await upsert("shippingRates/seed-rate-express", { zoneId: "seed-zone-express", name: "Express Delivery (1-2 days)", method: "flat", amountMinor: 19900, currency: "INR", minWeightGrams: 0, maxWeightGrams: null, freeAboveMinor: 199900, status: "active", ...persisted() }));
track("shippingRates/seed-rate-free-india", await upsert("shippingRates/seed-rate-free-india", { zoneId: "seed-zone-india", name: "Free Delivery", method: "free", amountMinor: 0, currency: "INR", minWeightGrams: 0, maxWeightGrams: null, freeAboveMinor: null, status: "inactive", ...persisted() }));
track("shippingRates/seed-rate-intl", await upsert("shippingRates/seed-rate-intl", { zoneId: "seed-zone-international", name: "International Standard (7-14 days)", method: "flat", amountMinor: 149900, currency: "INR", minWeightGrams: 0, maxWeightGrams: null, freeAboveMinor: null, status: "active", ...persisted() }));

// ── Coupons ─────────────────────────────────────────────────
track("coupons/seed-coupon-welcome", await upsert("coupons/seed-coupon-welcome", { code: "WELCOME10", discountType: "percent", discountValue: 1000, minOrderMinor: 50000, maxUsage: 100, usageCount: 3, status: "active", description: "10% off for new customers. Min order ₹500.", endDate: null, ...persisted() }));
track("coupons/seed-coupon-flat", await upsert("coupons/seed-coupon-flat", { code: "FLAT200", discountType: "fixed", discountValue: 20000, minOrderMinor: 100000, maxUsage: 50, usageCount: 1, status: "active", description: "₹200 off orders above ₹1000.", endDate: null, ...persisted() }));
track("coupons/seed-coupon-launch", await upsert("coupons/seed-coupon-launch", { code: "LAUNCH15", discountType: "percent", discountValue: 1500, minOrderMinor: 0, maxUsage: 200, usageCount: 12, status: "active", description: "15% off — launch week promotion.", endDate: null, ...persisted() }));
track("coupons/seed-coupon-expired", await upsert("coupons/seed-coupon-expired", { code: "SAVE50", discountType: "fixed", discountValue: 5000, minOrderMinor: 0, maxUsage: 10, usageCount: 10, status: "inactive", description: "Expired promotional code.", endDate: null, ...persisted() }));

// ── Brands ──────────────────────────────────────────────────
track("brands/seed-brand-craftmill", await upsert("brands/seed-brand-craftmill", { name: "Craftmill", slug: "craftmill", description: "Small-batch Indian craftsmanship. Every piece is made in limited runs by regional artisans.", logo: null, status: "active", featured: true, seo: { noIndex: false }, ...persisted() }));
track("brands/seed-brand-terra", await upsert("brands/seed-brand-terra", { name: "Terra Home", slug: "terra-home", description: "Earthy, minimal home goods. Stoneware, wood and linen from independent studios.", logo: null, status: "active", featured: true, seo: { noIndex: false }, ...persisted() }));
track("brands/seed-brand-threadline", await upsert("brands/seed-brand-threadline", { name: "Threadline", slug: "threadline", description: "Contemporary apparel in natural fibres. No fast fashion, no shortcuts.", logo: null, status: "active", featured: false, seo: { noIndex: false }, ...persisted() }));

// ── Sample Orders ───────────────────────────────────────────
track("orders/seed-order-1", await upsert("orders/seed-order-1", {
  orderNumber: "ORD-DEMO-001", customerId: null,
  customerEmail: "priya.mehta@example.com", customerName: "Priya Mehta",
  status: "pending", paymentStatus: "cod_due", fulfillmentStatus: "unfulfilled",
  paymentMethod: "cod", currency: "INR",
  subtotalMinor: 449700, discountMinor: 0, shippingMinor: 9900, taxMinor: 0, totalMinor: 459600,
  items: [
    { productId: "seed-product-tee", variantId: "v1", sku: "TEE-NAV-M", name: "Everyday Cotton Tee", quantity: 2, unitPriceMinor: 149900, lineTotalMinor: 299800, currency: "INR", imageUrl: "" },
    { productId: "seed-product-tote", variantId: "v1", sku: "TOTE-SAND", name: "Canvas Everyday Tote", quantity: 1, unitPriceMinor: 149900, lineTotalMinor: 149900, currency: "INR", imageUrl: "" },
  ],
  shippingAddress: { fullName: "Priya Mehta", phone: "+91 98765 43210", line1: "14 Linking Road", line2: "Bandra West", city: "Mumbai", state: "Maharashtra", postalCode: "400050", country: "IN" },
  billingAddress: null, couponCode: null, notes: "Please pack carefully.", internalNotes: "", cancelledReason: null, ...persisted(),
}));

track("orders/seed-order-2", await upsert("orders/seed-order-2", {
  orderNumber: "ORD-DEMO-002", customerId: null,
  customerEmail: "rahul.singh@example.com", customerName: "Rahul Singh",
  status: "confirmed", paymentStatus: "paid", fulfillmentStatus: "unfulfilled",
  paymentMethod: "other_online", currency: "INR",
  subtotalMinor: 429900, discountMinor: 42990, shippingMinor: 9900, taxMinor: 0, totalMinor: 396810,
  items: [{ productId: "seed-product-lamp", variantId: "v1", sku: "LAMP-OAK", name: "Linen Table Lamp", quantity: 1, unitPriceMinor: 429900, lineTotalMinor: 429900, currency: "INR", imageUrl: "" }],
  shippingAddress: { fullName: "Rahul Singh", phone: "+91 87654 32109", line1: "7B Vasant Vihar", line2: "", city: "New Delhi", state: "Delhi", postalCode: "110057", country: "IN" },
  billingAddress: null, couponCode: "WELCOME10", notes: "", internalNotes: "Paid via UPI. Coupon verified.", cancelledReason: null, ...persisted(),
}));

track("orders/seed-order-3", await upsert("orders/seed-order-3", {
  orderNumber: "ORD-DEMO-003", customerId: null,
  customerEmail: "zara.khan@example.com", customerName: "Zara Khan",
  status: "processing", paymentStatus: "paid", fulfillmentStatus: "unfulfilled",
  paymentMethod: "other_online", currency: "INR",
  subtotalMinor: 139800, discountMinor: 0, shippingMinor: 9900, taxMinor: 0, totalMinor: 149700,
  items: [{ productId: "seed-product-mug", variantId: "v1", sku: "MUG-CLAY", name: "Stoneware Coffee Mug", quantity: 2, unitPriceMinor: 69900, lineTotalMinor: 139800, currency: "INR", imageUrl: "" }],
  shippingAddress: { fullName: "Zara Khan", phone: "+91 76543 21098", line1: "22 Indiranagar 100ft Road", line2: "", city: "Bengaluru", state: "Karnataka", postalCode: "560038", country: "IN" },
  billingAddress: null, couponCode: null, notes: "Gift wrap please.", internalNotes: "", cancelledReason: null, ...persisted(),
}));

track("orders/seed-order-4", await upsert("orders/seed-order-4", {
  orderNumber: "ORD-DEMO-004", customerId: null,
  customerEmail: "amit.patel@example.com", customerName: "Amit Patel",
  status: "fulfilled", paymentStatus: "paid", fulfillmentStatus: "fulfilled",
  paymentMethod: "other_online", currency: "INR",
  subtotalMinor: 599700, discountMinor: 20000, shippingMinor: 0, taxMinor: 0, totalMinor: 579700,
  items: [
    { productId: "seed-product-hoodie", variantId: "v1", sku: "HOOD-CHAR-M", name: "Weekend Fleece Hoodie", quantity: 1, unitPriceMinor: 329900, lineTotalMinor: 329900, currency: "INR", imageUrl: "" },
    { productId: "seed-product-socks", variantId: "v1", sku: "SOCK-M-NAVY", name: "Ribbed Everyday Socks", quantity: 2, unitPriceMinor: 59900, lineTotalMinor: 119800, currency: "INR", imageUrl: "" },
    { productId: "seed-product-tote", variantId: "v1", sku: "TOTE-SAND", name: "Canvas Everyday Tote", quantity: 1, unitPriceMinor: 149900, lineTotalMinor: 149900, currency: "INR", imageUrl: "" },
  ],
  shippingAddress: { fullName: "Amit Patel", phone: "+91 65432 10987", line1: "11 Navrangpura", line2: "", city: "Ahmedabad", state: "Gujarat", postalCode: "380009", country: "IN" },
  billingAddress: null, couponCode: "FLAT200", notes: "", internalNotes: "Dispatched via DTDC. Tracking updated.", cancelledReason: null, ...persisted(),
}));

// Order events
const events = [
  { orderPath: "orders/seed-order-1", id: "e1", type: "status_changed", fromStatus: null, toStatus: "pending", note: "Order received", actorId: "storefront" },
  { orderPath: "orders/seed-order-2", id: "e1", type: "status_changed", fromStatus: "pending", toStatus: "confirmed", note: "Payment verified via UPI", actorId: actor },
  { orderPath: "orders/seed-order-3", id: "e1", type: "status_changed", fromStatus: "confirmed", toStatus: "processing", note: "Handed to warehouse", actorId: actor },
  { orderPath: "orders/seed-order-4", id: "e1", type: "status_changed", fromStatus: "processing", toStatus: "fulfilled", note: "Dispatched via DTDC", actorId: actor },
  { orderPath: "orders/seed-order-4", id: "e2", type: "note_added", fromStatus: "fulfilled", toStatus: "fulfilled", note: "Customer confirmed delivery by WhatsApp", actorId: actor },
];
for (const event of events) {
  track(`${event.orderPath}/events/${event.id}`, await upsert(`${event.orderPath}/events/${event.id}`, { schemaVersion: 1, type: event.type, fromStatus: event.fromStatus, toStatus: event.toStatus, note: event.note, actorId: event.actorId, createdAt: ts(), updatedAt: ts(), createdBy: event.actorId, updatedBy: event.actorId }));
}

// ── Sample Shipment ──────────────────────────────────────────
track("shipments/seed-shipment-1", await upsert("shipments/seed-shipment-1", {
  orderId: "seed-order-4", orderNumber: "ORD-DEMO-004", carrier: "DTDC", trackingNumber: "DTDC123456789IN",
  status: "in_transit", shippedAt: ts(), deliveredAt: null, ...persisted(),
}));

// ── Customer profiles ────────────────────────────────────────
track("customerProfiles/seed-customer-1", await upsert("customerProfiles/seed-customer-1", { email: "priya.mehta@example.com", normalizedEmail: "priya.mehta@example.com", displayName: "Priya Mehta", phone: "+91 98765 43210", status: "active", tags: ["vip"], notes: "Repeat customer", marketingOptIn: true, ...persisted() }));
track("customerProfiles/seed-customer-2", await upsert("customerProfiles/seed-customer-2", { email: "rahul.singh@example.com", normalizedEmail: "rahul.singh@example.com", displayName: "Rahul Singh", phone: "+91 87654 32109", status: "active", tags: [], notes: "", marketingOptIn: false, ...persisted() }));

// ── Contact Queries (from storefront cart) ───────────────────
track("contactQueries/seed-query-1", await upsert("contactQueries/seed-query-1", { name: "Meera Kulkarni", email: "meera.k@example.com", phone: "+91 99887 76655", source: "storefront-cart", status: "new", referenceId: "seed-query-1", itemCount: 1, totalMinor: 69900, currency: "INR", message: "Can I pay on delivery?", items: [{ slug: "stoneware-coffee-mug", name: "Stoneware Coffee Mug", sku: "MUG-CLAY", quantity: 1, unitPriceMinor: 69900 }], requestId: "seed", ...persisted() }));

process.stdout.write(`Seed-flows complete for ${projectId}.\nnewDocuments=${created.length}\n`);
created.forEach((p) => process.stdout.write(`  + ${p}\n`));
