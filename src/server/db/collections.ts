export const rootCollections = {
  adminUsers: "adminUsers", adminSessions: "adminSessions", roles: "roles", auditLogs: "auditLogs", rateLimits: "rateLimits",
  products: "products", categories: "categories", brands: "brands", collections: "collections", attributes: "attributes", productReviews: "productReviews",
  warehouses: "warehouses", inventory: "inventory", inventoryMovements: "inventoryMovements", inventoryReservations: "inventoryReservations",
  customerProfiles: "customerProfiles", customerGroups: "customerGroups", contactQueries: "contactQueries", supportTickets: "supportTickets",
  carts: "carts", wishlists: "wishlists", checkoutSessions: "checkoutSessions", orders: "orders", bulkOrders: "bulkOrders",
  payments: "payments", transactions: "transactions", refunds: "refunds", invoices: "invoices", taxRates: "taxRates", webhookEvents: "webhookEvents",
  shipments: "shipments", shippingZones: "shippingZones", shippingRates: "shippingRates", serviceablePincodes: "serviceablePincodes", returns: "returns",
  coupons: "coupons", couponRedemptions: "couponRedemptions", promotions: "promotions", weeklyDeals: "weeklyDeals", newsletterSubscribers: "newsletterSubscribers",
  banners: "banners", heroSlides: "heroSlides", features: "features", pages: "pages", blogs: "blogs", blogCategories: "blogCategories", faqs: "faqs", faqCategories: "faqCategories",
  testimonials: "testimonials", processSteps: "processSteps", teamMembers: "teamMembers", officeLocations: "officeLocations", aboutSections: "aboutSections", homepageSections: "homepageSections", navigationMenus: "navigationMenus",
  mediaAssets: "mediaAssets", settings: "settings", seoRedirects: "seoRedirects", notificationTemplates: "notificationTemplates",
  idempotencyKeys: "idempotencyKeys", uniqueKeys: "uniqueKeys", outboxEvents: "outboxEvents", jobs: "jobs", migrations: "migrations", dailyMetrics: "dailyMetrics",
} as const;

export type RootCollectionName = keyof typeof rootCollections;
export const subcollectionNames = ["variants", "addresses", "items", "events"] as const;
export type SubcollectionName = (typeof subcollectionNames)[number];
