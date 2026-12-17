import { readFileSync } from "node:fs";
import { cert, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { contentModuleMap } from "../src/features/content/modules";
import type { ContentModuleDef, FieldDef } from "../src/features/content/modules";

/**
 * Idempotent live-project storefront seed. Creates demo catalog/content documents in the
 * real Firestore project behind GOOGLE_APPLICATION_CREDENTIALS when they are missing.
 * Never run with emulator host variables present; never against the demo emulator project.
 */

const persisted = (actor = "seed") => ({ schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actor, updatedBy: actor });

function baseValue(field: FieldDef): unknown {
  switch (field.type) {
    case "boolean": return false;
    case "number": case "money": case "percent": return 0;
    case "tags": return [];
    case "select": return field.options?.[0]?.value ?? "";
    default: return "";
  }
}

function contentDoc(module: ContentModuleDef, overrides: Record<string, unknown>): Record<string, unknown> {
  const doc: Record<string, unknown> = {};
  for (const field of module.fields) doc[field.name] = overrides[field.name] ?? baseValue(field);
  return { ...doc, ...persisted() };
}

const CATEGORY_IDS = ["seed-apparel", "seed-accessories", "seed-home"];
const PRODUCT_IDS = ["seed-product-tee", "seed-product-hoodie", "seed-product-tote", "seed-product-mug", "seed-product-lamp", "seed-product-socks"];

const products = [
  { id: PRODUCT_IDS[0], name: "Everyday Cotton Tee", slug: "everyday-cotton-tee", shortDescription: "Long-staple cotton tee with a relaxed drape.", categoryIds: [CATEGORY_IDS[0]], collectionIds: ["seed-collection-summer"], featured: true, tags: ["cotton", "wardrobe"], specifications: { material: "100% cotton", care: "Machine wash cold" }, variants: [{ sku: "TEE-NAV-M", mrp: 199900, selling: 149900, size: "m", sizeLabel: "M", colour: "navy", colourLabel: "Navy" }, { sku: "TEE-NAT-L", mrp: 199900, selling: 159900, size: "l", sizeLabel: "L", colour: "natural", colourLabel: "Natural" }] },
  { id: PRODUCT_IDS[1], name: "Weekend Fleece Hoodie", slug: "weekend-fleece-hoodie", shortDescription: "Brushed heavyweight fleece with taped seams.", categoryIds: [CATEGORY_IDS[0]], collectionIds: [], featured: true, tags: ["fleece", "cosy"], specifications: { weight_gsm: 380, fit: "Relaxed" }, variants: [{ sku: "HOOD-CHAR-M", mrp: 399900, selling: 329900, size: "m", sizeLabel: "M", colour: "charcoal", colourLabel: "Charcoal" }, { sku: "HOOD-CHAR-L", mrp: 399900, selling: 329900, size: "l", sizeLabel: "L", colour: "charcoal", colourLabel: "Charcoal" }] },
  { id: PRODUCT_IDS[2], name: "Canvas Everyday Tote", slug: "canvas-everyday-tote", shortDescription: "16 oz canvas tote with an inner zip pocket.", categoryIds: [CATEGORY_IDS[1]], collectionIds: ["seed-collection-summer"], featured: true, tags: ["canvas", "carry"], specifications: { capacity_l: 18, pockets: 2 }, variants: [{ sku: "TOTE-SAND", mrp: 179900, selling: 139900, size: "one", sizeLabel: "One size", colour: "sand", colourLabel: "Sand" }] },
  { id: PRODUCT_IDS[3], name: "Stoneware Coffee Mug", slug: "stoneware-coffee-mug", shortDescription: "Reactive-glaze stoneware mug, 320 ml.", categoryIds: [CATEGORY_IDS[2]], collectionIds: [], featured: false, tags: ["ceramic", "kitchen"], specifications: { volume_ml: 320, dishwasher_safe: true }, variants: [{ sku: "MUG-CLAY", mrp: 89900, selling: 69900, size: "one", sizeLabel: "One size", colour: "clay", colourLabel: "Clay" }] },
  { id: PRODUCT_IDS[4], name: "Linen Table Lamp", slug: "linen-table-lamp", shortDescription: "Solid oak base with a washed linen shade.", categoryIds: [CATEGORY_IDS[2]], collectionIds: [], featured: true, tags: ["lighting", "oak"], specifications: { height_mm: 420, bulb: "E27 max 9W" }, variants: [{ sku: "LAMP-OAK", mrp: 499900, selling: 429900, size: "one", sizeLabel: "One size", colour: "oak", colourLabel: "Oak" }] },
  { id: PRODUCT_IDS[5], name: "Ribbed Everyday Socks", slug: "ribbed-everyday-socks", shortDescription: "Merino-blend ribbed socks in pairs of two.", categoryIds: [CATEGORY_IDS[0]], collectionIds: [], featured: false, tags: ["merino", "basics"], specifications: { material: "Merino blend", pack: 2 }, variants: [{ sku: "SOCK-M-NAVY", mrp: 79900, selling: 59900, size: "m", sizeLabel: "M", colour: "navy", colourLabel: "Navy" }, { sku: "SOCK-L-NAVY", mrp: 79900, selling: 59900, size: "l", sizeLabel: "L", colour: "navy", colourLabel: "Navy" }] },
];

async function seedDoc(db: ReturnType<typeof getFirestore>, path: string, data: Record<string, unknown>): Promise<boolean> {
  const reference = db.doc(path);
  const snapshot = await reference.get();
  if (snapshot.exists) return false;
  await reference.create(data);
  return true;
}

async function main(): Promise<void> {
  const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!keyPath) throw new Error("GOOGLE_APPLICATION_CREDENTIALS must be set");
  if (process.env.FIRESTORE_EMULATOR_HOST || process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error("Emulator host variables must be unset for a live seed");
  const serviceAccount = JSON.parse(readFileSync(keyPath, "utf8")) as ServiceAccount;
  const projectId = serviceAccount.projectId ?? process.env.FIREBASE_PROJECT_ID ?? "";
  if (!projectId || projectId === "demo-bemotion") throw new Error("A real (non-emulator) Firebase project is required");
  initializeApp({ credential: cert(serviceAccount), projectId });
  const db = getFirestore();

  const created: string[] = [];
  const track = (label: string, did: boolean) => { if (did) created.push(label); };

  track("settings/store", await seedDoc(db, "settings/store", { storeName: "BeMotion Store", defaultCurrency: "INR", timeZone: "Asia/Kolkata", locale: "en-IN", taxDisplayMode: "exclusive", ...persisted() }));

  const categories = [
    { id: CATEGORY_IDS[0], name: "Apparel", slug: "apparel", description: "Everyday wardrobe staples made from natural fibres.", displayOrder: 1 },
    { id: CATEGORY_IDS[1], name: "Accessories", slug: "accessories", description: "Carry and companion pieces for daily routines.", displayOrder: 2 },
    { id: CATEGORY_IDS[2], name: "Home", slug: "home", description: "Objects that make a space feel settled.", displayOrder: 3 },
  ];
  void categories.length;
  for (const category of categories) {
    track(`categories/${category.id}`, await seedDoc(db, `categories/${category.id}`, { name: category.name, slug: category.slug, parentId: null, ancestorIds: [], description: category.description, image: null, status: "active", displayOrder: category.displayOrder, seo: { noIndex: false }, ...persisted() }));
  }

  track("attributes/seed-attr-size", await seedDoc(db, "attributes/seed-attr-size", { key: "size", label: "Size", valueType: "option", options: [{ valueKey: "m", label: "M" }, { valueKey: "l", label: "L" }, { valueKey: "one", label: "One size" }], filterable: true, variantAxis: true, status: "active", ...persisted() }));
  track("attributes/seed-attr-colour", await seedDoc(db, "attributes/seed-attr-colour", { key: "colour", label: "Colour", valueType: "option", options: [{ valueKey: "navy", label: "Navy" }, { valueKey: "charcoal", label: "Charcoal" }, { valueKey: "sand", label: "Sand" }, { valueKey: "natural", label: "Natural" }, { valueKey: "clay", label: "Clay" }, { valueKey: "oak", label: "Oak" }], filterable: true, variantAxis: true, status: "active", ...persisted() }));

  for (const product of products) {
    track(`products/${product.id}`, await seedDoc(db, `products/${product.id}`, {
      name: product.name, slug: product.slug, shortDescription: product.shortDescription, description: `${product.shortDescription} Cut and finished in small batches so every piece stays honest to the material.`,
      categoryIds: product.categoryIds, brandId: null, collectionIds: product.collectionIds, tags: product.tags,
      specifications: product.specifications, attributes: {}, media: [], seo: { noIndex: false }, publicationStatus: "published",
      featured: product.featured, relatedProductIds: [], requiresShipping: true, taxCode: null, ...persisted(),
    }));
    for (const [index, variant] of product.variants.entries()) {
      track(`products/${product.id}/variants/v${index + 1}`, await seedDoc(db, `products/${product.id}/variants/v${index + 1}`, {
        productId: product.id, sku: variant.sku, barcode: null,
        attributes: [
          { attributeId: "seed-attr-size", valueKey: variant.size, label: variant.sizeLabel },
          { attributeId: "seed-attr-colour", valueKey: variant.colour, label: variant.colourLabel },
        ],
        mrpMinor: variant.mrp, sellingPriceMinor: variant.selling, costPriceMinor: null, currency: "INR", media: [], weightGrams: null, dimensionsMm: null, status: "active", ...persisted(),
      }));
    }
  }

  const contentSeeds: { moduleId: string; docs: { id: string; overrides: Record<string, unknown> }[] }[] = [
    { moduleId: "hero-slider", docs: [{ id: "seed-hero-main", overrides: { heading: "Everyday essentials, built to last.", subheading: "New season", description: "A compact catalogue of thoughtfully made products, confirmed personally by our team.", desktopImageUrl: "", mobileImageUrl: "", ctaText: "Shop the catalogue", ctaUrl: "/products", status: "published", displayOrder: 0, visible: true } }] },
    { moduleId: "features", docs: [
      { id: "seed-feature-1", overrides: { title: "Small-batch production", description: "Every run is capped so quality stays repeatable.", icon: "sparkles", status: "active", displayOrder: 1 } },
      { id: "seed-feature-2", overrides: { title: "Natural materials", description: "Cotton, wool, stoneware and oak across the range.", icon: "leaf", status: "active", displayOrder: 2 } },
      { id: "seed-feature-3", overrides: { title: "Personal service", description: "Real people confirm every order and quotation.", icon: "headphones", status: "active", displayOrder: 3 } },
    ] },
    { moduleId: "testimonials", docs: [
      { id: "seed-testimonial-1", overrides: { personName: "Anita Rao", roleOrCompany: "Repeat customer", quote: "The tee survived fifty washes and still holds its shape.", rating: 5, portraitUrl: "", status: "published", displayOrder: 1, visible: true } },
      { id: "seed-testimonial-2", overrides: { personName: "Dev Sharma", roleOrCompany: "Studio owner", quote: "The lamp is the first thing clients comment on in the meeting room.", rating: 5, portraitUrl: "", status: "published", displayOrder: 2, visible: true } },
      { id: "seed-testimonial-3", overrides: { personName: "Meera Kulkarni", roleOrCompany: "Gift shopper", quote: "Quotation came within the hour and the packaging was lovely.", rating: 4, portraitUrl: "", status: "published", displayOrder: 3, visible: true } },
    ] },
    { moduleId: "blogs", docs: [
      { id: "seed-blog-1", overrides: { title: "How we choose materials", slug: "how-we-choose-materials", excerpt: "A short tour of the fibres and clays behind this season's range.", body: "We start with the material and design backwards from it.\n\nCotton is chosen for staple length, stoneware for how the glaze breaks over edges, oak for grain direction. Everything else follows.", coverImageUrl: "", author: "BeMotion team", category: "Craft", status: "published", displayOrder: 1 } },
      { id: "seed-blog-2", overrides: { title: "Caring for stoneware", slug: "caring-for-stoneware", excerpt: "Three habits that keep reactive glazes looking new.", body: "Rinse promptly, avoid thermal shock, and embrace the crazing that develops over years — it is the surface writing its own history.", coverImageUrl: "", author: "BeMotion team", category: "Care", status: "published", displayOrder: 2 } },
    ] },
    { moduleId: "pages", docs: [{ id: "seed-page-about", overrides: { title: "About BeMotion", slug: "about", body: "BeMotion began with a simple brief: make fewer, better things and stand behind them.\n\nThis storefront is the public face of the BeMotion Commerce platform. The catalogue you see is read live from our database, and every cart enquiry reaches the operations team directly.", seoTitle: "About BeMotion", seoDescription: "The story behind the BeMotion storefront.", status: "published", displayOrder: 1 } }] },
    { moduleId: "collections", docs: [
      { id: "seed-collection-summer", overrides: { name: "Summer Essentials", slug: "summer-essentials", description: "Light layers and carry pieces for warmer days.", bannerUrl: "", featured: true, productIds: [PRODUCT_IDS[0], PRODUCT_IDS[2]], status: "active", displayOrder: 1 } },
      { id: "seed-collection-gifts", overrides: { name: "Gifting Picks", slug: "gifting-picks", description: "Small objects that are easy to give and hard to put down.", bannerUrl: "", featured: true, productIds: [PRODUCT_IDS[3], PRODUCT_IDS[5]], status: "active", displayOrder: 2 } },
    ] },
  ];

  for (const seed of contentSeeds) {
    const mod = contentModuleMap[seed.moduleId];
    if (!mod) throw new Error(`Unknown content module ${seed.moduleId}`);
    for (const doc of seed.docs) {
      track(`${mod.collection}/${doc.id}`, await seedDoc(db, `${mod.collection}/${doc.id}`, contentDoc(mod, doc.overrides)));
    }
  }

  process.stdout.write(`Live seed complete for project ${projectId}.\n`);
  process.stdout.write(`newDocuments=${created.length}\n`);
  created.forEach((label) => process.stdout.write(`  + ${label}\n`));
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Live seed failed"}\n`);
  process.exitCode = 1;
});
