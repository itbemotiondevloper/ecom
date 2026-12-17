import type { LucideIcon } from "lucide-react";
import {
  Award, BarChart3, Bell, Boxes, CreditCard, FileText, Folder, HelpCircle, Image as ImageIcon, Info,
  Layers, LayoutDashboard, ListOrdered, MapPin, Megaphone, MessageSquare, Package, Quote, ScrollText, Settings,
  ShieldCheck, ShoppingCart, SlidersHorizontal, Sparkles, Star, Tag, Tags, Truck, UserRound, Users, Warehouse,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  permission: string;
  icon: LucideIcon;
  description?: string;
  badge?: "new" | "soon";
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
  defaultOpen?: boolean;
}

export const navigationGroups: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    defaultOpen: true,
    items: [
      { label: "Dashboard", href: "/admin", permission: "dashboard.view", icon: LayoutDashboard, description: "Store performance at a glance" },
    ],
  },
  {
    id: "catalog",
    label: "Catalog",
    defaultOpen: true,
    items: [
      { label: "Products", href: "/admin/products", permission: "products.view", icon: Package, description: "Products, variants and pricing" },
      { label: "Categories", href: "/admin/categories", permission: "categories.view", icon: Tags, description: "Product categories and subcategories" },
      { label: "Brands", href: "/admin/brands", permission: "products.view", icon: Award, description: "Brand profiles" },
      { label: "Collections", href: "/admin/collections", permission: "products.view", icon: Layers, description: "Curated product collections" },
      { label: "Attributes", href: "/admin/attributes", permission: "products.view", icon: SlidersHorizontal, description: "Configurable product attributes" },
      { label: "Inventory", href: "/admin/inventory", permission: "inventory.view", icon: Warehouse, description: "Stock, reservations and movements" },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    items: [
      { label: "Orders", href: "/admin/orders", permission: "orders.view", icon: ShoppingCart, description: "Order lifecycle and fulfilment" },
      { label: "Bulk Orders", href: "/admin/bulk-orders", permission: "bulk_orders.manage", icon: Boxes, description: "Wholesale and bulk enquiries" },
      { label: "Customers", href: "/admin/customers", permission: "customers.view", icon: Users, description: "Customer profiles and history" },
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    items: [
      { label: "Coupons", href: "/admin/coupons", permission: "coupons.manage", icon: Tag, description: "Discount codes and eligibility" },
      { label: "Weekly Deals", href: "/admin/content/weekly-deals", permission: "weekly_deals.manage", icon: Sparkles, description: "Scheduled product deals" },
      { label: "Promotions", href: "/admin/content/promotions", permission: "promotions.manage", icon: Megaphone, description: "Automated promotions" },
      { label: "Reviews", href: "/admin/content/reviews", permission: "reviews.moderate", icon: Star, description: "Moderate product reviews" },
      { label: "Subscribers", href: "/admin/content/subscribers", permission: "subscribers.manage", icon: Bell, description: "Newsletter subscribers" },
    ],
  },
  {
    id: "website",
    label: "Website",
    items: [
      { label: "Hero Slider", href: "/admin/content/hero-slider", permission: "hero_slides.manage", icon: ImageIcon, description: "Homepage hero slides" },
      { label: "Banners", href: "/admin/content/banners", permission: "banners.manage", icon: ImageIcon, description: "Promotional banners" },
      { label: "Homepage Sections", href: "/admin/content/homepage-sections", permission: "homepage.manage", icon: LayoutDashboard, description: "Configurable home sections" },
      { label: "Features", href: "/admin/content/features", permission: "features.manage", icon: Sparkles, description: "Store feature highlights" },
      { label: "About Section", href: "/admin/content/about-sections", permission: "about.manage", icon: Info, description: "About page content" },
      { label: "Process Steps", href: "/admin/content/process-steps", permission: "process_steps.manage", icon: ListOrdered, description: "How it works steps" },
      { label: "Testimonials", href: "/admin/content/testimonials", permission: "testimonials.manage", icon: Quote, description: "Customer testimonials" },
      { label: "Teams", href: "/admin/content/team-members", permission: "teams.manage", icon: UserRound, description: "Team profiles" },
      { label: "Office Locations", href: "/admin/content/office-locations", permission: "locations.manage", icon: MapPin, description: "Stores and offices" },
    ],
  },
  {
    id: "content",
    label: "Content",
    items: [
      { label: "Pages", href: "/admin/content/pages", permission: "pages.manage", icon: FileText, description: "Static website pages" },
      { label: "Blogs", href: "/admin/content/blogs", permission: "blogs.manage", icon: FileText, description: "Articles and guides" },
      { label: "Blog Categories", href: "/admin/content/blog-categories", permission: "blogs.manage", icon: Folder, description: "Blog taxonomies" },
      { label: "FAQs", href: "/admin/content/faqs", permission: "faqs.manage", icon: HelpCircle, description: "Frequently asked questions" },
      { label: "Media Library", href: "/admin/media", permission: "media.view", icon: ImageIcon, description: "Images and video assets" },
      { label: "Contact Queries", href: "/admin/content/contact-queries", permission: "contact_queries.manage", icon: MessageSquare, description: "Customer enquiries" },
    ],
  },
  {
    id: "finance",
    label: "Finance & shipping",
    items: [
      { label: "Payments", href: "/admin/payments", permission: "payments.view", icon: CreditCard, description: "Transactions and refunds" },
      { label: "Shipping", href: "/admin/shipping", permission: "shipping.manage", icon: Truck, description: "Zones, rates and shipments" },
      { label: "Reports", href: "/admin/reports", permission: "reports.view", icon: BarChart3, description: "Sales and inventory reports" },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    items: [
      { label: "Admin Users", href: "/admin/users", permission: "admin_users.view", icon: Users, description: "Administrator accounts" },
      { label: "Roles & Permissions", href: "/admin/roles", permission: "roles.view", icon: ShieldCheck, description: "Access control" },
      { label: "Audit Logs", href: "/admin/audit-logs", permission: "audit_logs.view", icon: ScrollText, description: "Security activity" },
      { label: "Settings", href: "/admin/settings", permission: "settings.view", icon: Settings, description: "Store configuration" },
    ],
  },
];

export function visibleGroups(permissions: ReadonlySet<string> | readonly string[]): NavGroup[] {
  const set = permissions instanceof Set ? permissions : new Set(permissions);
  return navigationGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => set.has(item.permission)) }))
    .filter((group) => group.items.length > 0);
}

export function allNavItems(): NavItem[] {
  return navigationGroups.flatMap((group) => group.items);
}

export function breadcrumbsForPath(pathname: string): { label: string; href?: string }[] {
  const match = allNavItems().filter((item) => item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href)).sort((a, b) => b.href.length - a.href.length)[0];
  if (!match) return [{ label: "Dashboard", href: "/admin" }, { label: "Administration" }];
  if (match.href === "/admin") return [{ label: "Dashboard" }];
  const group = navigationGroups.find((item) => item.items.some((nav) => nav.href === match.href));
  const rest = pathname.slice(match.href.length).split("/").filter(Boolean);
  return [
    { label: "Dashboard", href: "/admin" },
    ...(group ? [{ label: group.label }] : []),
    { label: match.label, href: rest.length ? match.href : undefined },
    ...rest.map((segment) => ({ label: segment.replaceAll("-", " ").replace(/\b\w/g, (char) => char.toUpperCase()) })),
  ];
}

export const sidebarStorageKey = "bemotion-sidebar-collapsed";
export const groupStorageKey = "bemotion-nav-groups";
