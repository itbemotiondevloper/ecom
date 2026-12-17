export const permissionGroups = {
  dashboard: ["dashboard.view"],
  products: ["products.view", "products.create", "products.update", "products.archive", "products.publish", "products.export", "categories.view", "categories.create", "categories.update", "categories.archive", "brands.manage", "collections.manage", "attributes.manage"],
  inventory: ["inventory.view", "inventory.adjust", "inventory.movements.view", "warehouses.manage"],
  orders: ["orders.view", "orders.create", "orders.update", "orders.cancel", "orders.export", "bulk_orders.manage", "customers.view", "customers.update", "customers.export"],
  finance: ["payments.view", "refunds.view", "refunds.approve", "refunds.execute", "invoices.view", "invoices.export", "returns.manage", "shipping.manage", "taxes.manage"],
  marketing: ["coupons.manage", "promotions.manage", "weekly_deals.manage", "reviews.moderate", "subscribers.manage"],
  content: ["banners.manage", "hero_slides.manage", "features.manage", "blogs.manage", "blogs.publish", "pages.manage", "pages.publish", "faqs.manage", "testimonials.manage", "process_steps.manage", "teams.manage", "about.manage", "locations.manage", "navigation.manage", "homepage.manage", "media.view", "media.upload", "media.update", "media.delete", "contact_queries.manage", "support_tickets.manage"],
  settings: ["settings.view", "settings.update", "settings.security.manage", "seo.manage", "reports.view", "reports.export"],
  administration: ["admin_users.view", "admin_users.create", "admin_users.update", "admin_users.suspend", "admin_users.assign_roles", "admin_users.revoke_sessions", "roles.view", "roles.create", "roles.update", "roles.archive", "audit_logs.view"],
} as const;

export const permissionKeys = Object.values(permissionGroups).flat() as [string, ...string[]];
export type PermissionKey = (typeof permissionKeys)[number];

export const permissionCatalogue: readonly { key: PermissionKey; module: keyof typeof permissionGroups; implemented: boolean; sensitive: boolean }[] = Object.entries(permissionGroups).flatMap(([module, keys]) => keys.map((key) => ({
  key: key as PermissionKey,
  module: module as keyof typeof permissionGroups,
  implemented: ["dashboard.view", "products.view", "products.create", "products.update", "products.archive", "orders.view", "orders.create", "admin_users.view", "admin_users.create", "admin_users.update", "admin_users.suspend", "admin_users.assign_roles", "admin_users.revoke_sessions", "roles.view", "roles.create", "roles.update", "roles.archive", "audit_logs.view", "settings.security.manage"].includes(key),
  sensitive: key.includes("security") || key.includes("revoke") || key.includes("suspend") || key.includes("refunds.execute") || key.includes("admin_users") || key.includes("roles.") || key === "audit_logs.view",
})));

export const defaultRoles = [
  { id: "super-admin", name: "Super Admin", description: "Protected full-access administrator role.", permissions: permissionKeys, system: true },
  { id: "store-manager", name: "Store Manager", description: "Operations oversight with no security administration.", permissions: ["dashboard.view", "products.view", "products.update", "categories.view", "inventory.view", "orders.view", "orders.update", "customers.view", "reports.view"], system: true },
  { id: "product-manager", name: "Product Manager", description: "Catalog and content product maintenance.", permissions: ["dashboard.view", "products.view", "products.create", "products.update", "products.archive", "categories.view", "categories.create", "categories.update", "brands.manage", "collections.manage", "attributes.manage", "media.view", "media.upload"], system: true },
  { id: "inventory-manager", name: "Inventory Manager", description: "Inventory visibility and stock operations.", permissions: ["dashboard.view", "products.view", "inventory.view", "inventory.adjust", "inventory.movements.view", "warehouses.manage"], system: true },
  { id: "order-manager", name: "Order Manager", description: "Order and fulfillment operations.", permissions: ["dashboard.view", "orders.view", "orders.create", "orders.update", "orders.cancel", "bulk_orders.manage", "customers.view", "returns.manage", "shipping.manage"], system: true },
  { id: "content-manager", name: "Content Manager", description: "Website content publication and media.", permissions: ["dashboard.view", "banners.manage", "hero_slides.manage", "features.manage", "blogs.manage", "blogs.publish", "pages.manage", "pages.publish", "faqs.manage", "testimonials.manage", "process_steps.manage", "teams.manage", "about.manage", "locations.manage", "navigation.manage", "homepage.manage", "media.view", "media.upload", "media.update", "media.delete"], system: true },
  { id: "marketing-manager", name: "Marketing Manager", description: "Promotions, reviews and subscriber operations.", permissions: ["dashboard.view", "products.view", "coupons.manage", "promotions.manage", "weekly_deals.manage", "reviews.moderate", "subscribers.manage", "reports.view"], system: true },
  { id: "finance-manager", name: "Finance Manager", description: "Finance visibility and refund approval, without execution.", permissions: ["dashboard.view", "orders.view", "payments.view", "refunds.view", "refunds.approve", "invoices.view", "invoices.export", "taxes.manage", "reports.view", "reports.export"], system: true },
  { id: "support-executive", name: "Support Executive", description: "Customer support and contact handling.", permissions: ["dashboard.view", "orders.view", "customers.view", "customers.update", "contact_queries.manage", "support_tickets.manage", "returns.manage"], system: true },
  { id: "analyst", name: "Analyst", description: "Read-only operational reporting.", permissions: ["dashboard.view", "products.view", "inventory.view", "orders.view", "customers.view", "payments.view", "reports.view", "reports.export"], system: true },
] as const satisfies readonly { id: string; name: string; description: string; permissions: readonly PermissionKey[]; system: boolean }[];

export function hasPermission(granted: ReadonlySet<string>, required: PermissionKey): boolean { return granted.has(required); }

export function canDelegatePermissions(actorPermissions: ReadonlySet<string>, requested: readonly string[], isSuperAdmin: boolean): boolean {
  return requested.every((permission) => permissionKeys.includes(permission) && (isSuperAdmin || actorPermissions.has(permission)));
}
