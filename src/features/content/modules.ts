export type FieldType =
  | "text" | "textarea" | "richtext" | "number" | "money" | "percent" | "boolean"
  | "select" | "date" | "datetime" | "slug" | "tags" | "url" | "email" | "color";

export interface FieldOption { value: string; label: string }

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: FieldOption[];
  placeholder?: string;
  hint?: string;
  defaultValue?: string | number | boolean | string[];
  span?: 1 | 2 | 3;
}

export interface ColumnDef {
  name: string;
  label: string;
  kind?: "text" | "status" | "money" | "boolean" | "number" | "date" | "tags" | "rating" | "image";
  className?: string;
}

export interface ContentModuleDef {
  id: string;
  collection: string;
  label: string;
  singular: string;
  group: string;
  description: string;
  permissionView: string;
  permissionManage: string;
  titleField: string;
  searchFields: string[];
  sortField: string;
  sortDirection: "asc" | "desc";
  statusField?: string;
  defaultStatus?: string;
  slugField?: string;
  uniqueNamespace?: string;
  fields: FieldDef[];
  columns: ColumnDef[];
  canCreate?: boolean;
}

const statusOptions: FieldOption[] = [
  { value: "draft", label: "Draft" }, { value: "published", label: "Published" }, { value: "archived", label: "Archived" },
];
const activeOptions: FieldOption[] = [
  { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }, { value: "archived", label: "Archived" },
];
const displayOrder: FieldDef = { name: "displayOrder", label: "Display order", type: "number", defaultValue: 0, hint: "Lower numbers appear first." };
const statusDraft: FieldDef = { name: "status", label: "Status", type: "select", options: statusOptions, defaultValue: "draft" };
const visible: FieldDef = { name: "visible", label: "Visible on website", type: "boolean", defaultValue: true };
const scheduledAt: FieldDef = { name: "scheduledAt", label: "Scheduled publish", type: "datetime", hint: "Optional. Used for scheduled content." };

function define(module: ContentModuleDef): ContentModuleDef { return module; }

export const contentModules: ContentModuleDef[] = [
  define({
    id: "hero-slider", collection: "heroSlides", label: "Hero Slider", singular: "Slide", group: "Website",
    description: "Homepage hero slides with desktop and mobile imagery.", permissionView: "hero_slides.manage", permissionManage: "hero_slides.manage",
    titleField: "heading", searchFields: ["heading", "subheading"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "heading", label: "Heading" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }, { name: "visible", label: "Visible", kind: "boolean" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "heading", label: "Heading", type: "text", required: true, span: 2 },
      { name: "subheading", label: "Subheading", type: "text", span: 2 },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "desktopImageUrl", label: "Desktop image URL", type: "url", span: 2, hint: "Use an image from the media library." },
      { name: "mobileImageUrl", label: "Mobile image URL", type: "url", span: 2 },
      { name: "ctaText", label: "CTA text", type: "text" },
      { name: "ctaUrl", label: "CTA URL", type: "text", hint: "Local path or full URL." },
      displayOrder, visible, statusDraft, scheduledAt,
    ],
  }),
  define({
    id: "banners", collection: "banners", label: "Banners", singular: "Banner", group: "Website",
    description: "Promotional banners across the storefront.", permissionView: "banners.manage", permissionManage: "banners.manage",
    titleField: "title", searchFields: ["title"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "title", label: "Title" }, { name: "position", label: "Position" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "title", label: "Banner title", type: "text", required: true, span: 2 },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "desktopImageUrl", label: "Desktop image URL", type: "url", span: 2 },
      { name: "mobileImageUrl", label: "Mobile image URL", type: "url", span: 2 },
      { name: "position", label: "Position", type: "select", options: [{ value: "home_top", label: "Home top" }, { value: "home_middle", label: "Home middle" }, { value: "category", label: "Category" }, { value: "sidebar", label: "Sidebar" }], defaultValue: "home_top" },
      { name: "targetUrl", label: "Target URL", type: "text" },
      displayOrder, visible, statusDraft, scheduledAt,
    ],
  }),
  define({
    id: "homepage-sections", collection: "homepageSections", label: "Homepage Sections", singular: "Section", group: "Website",
    description: "Configure and reorder the blocks shown on the homepage.", permissionView: "homepage.manage", permissionManage: "homepage.manage",
    titleField: "title", searchFields: ["title", "sectionType"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "title", label: "Section" }, { name: "sectionType", label: "Type" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }, { name: "visible", label: "Enabled", kind: "boolean" }],
    fields: [
      { name: "title", label: "Section title", type: "text", required: true, span: 2 },
      { name: "sectionType", label: "Section type", type: "select", required: true, options: [
        { value: "hero", label: "Hero slider" }, { value: "featured_products", label: "Featured products" }, { value: "featured_categories", label: "Featured categories" },
        { value: "collections", label: "Collections" }, { value: "new_arrivals", label: "New arrivals" }, { value: "bestsellers", label: "Bestsellers" },
        { value: "promotional_banners", label: "Promotional banners" }, { value: "weekly_deals", label: "Weekly deals" }, { value: "features", label: "Features" },
        { value: "testimonials", label: "Testimonials" }, { value: "about", label: "About section" }, { value: "blogs", label: "Blogs" },
        { value: "faqs", label: "FAQs" }, { value: "newsletter", label: "Newsletter" },
      ] },
      { name: "configNote", label: "Configuration note", type: "textarea", span: 2, hint: "Describe referenced products, categories or collections for the storefront team." },
      displayOrder, visible, statusDraft, scheduledAt,
    ],
  }),
  define({
    id: "features", collection: "features", label: "Features", singular: "Feature", group: "Website",
    description: "Store value propositions and feature highlights.", permissionView: "features.manage", permissionManage: "features.manage",
    titleField: "title", searchFields: ["title"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "active",
    columns: [{ name: "title", label: "Feature" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "title", label: "Feature title", type: "text", required: true, span: 2 },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "icon", label: "Icon name", type: "text", hint: "Lucide icon name, for example Truck or ShieldCheck." },
      { name: "imageUrl", label: "Image URL", type: "url" },
      displayOrder, { name: "status", label: "Status", type: "select", options: activeOptions, defaultValue: "active" },
    ],
  }),
  define({
    id: "about-sections", collection: "aboutSections", label: "About Section", singular: "About block", group: "Website",
    description: "About page content, mission, vision and highlights.", permissionView: "about.manage", permissionManage: "about.manage",
    titleField: "heading", searchFields: ["heading", "subheading"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "heading", label: "Heading" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "heading", label: "Heading", type: "text", required: true, span: 2 },
      { name: "subheading", label: "Subheading", type: "text", span: 2 },
      { name: "description", label: "Description", type: "richtext", span: 3 },
      { name: "mission", label: "Mission", type: "textarea", span: 2 },
      { name: "vision", label: "Vision", type: "textarea", span: 2 },
      { name: "highlights", label: "Business highlights", type: "tags", span: 2, hint: "Comma separated." },
      { name: "imageUrl", label: "Image URL", type: "url", span: 2 },
      displayOrder, visible, statusDraft,
    ],
  }),
  define({
    id: "process-steps", collection: "processSteps", label: "Process Steps", singular: "Step", group: "Website",
    description: "Explain how your service or ordering process works.", permissionView: "process_steps.manage", permissionManage: "process_steps.manage",
    titleField: "title", searchFields: ["title"], sortField: "stepNumber", sortDirection: "asc", statusField: "status", defaultStatus: "active",
    columns: [{ name: "stepNumber", label: "Step", kind: "number" }, { name: "title", label: "Title" }, { name: "status", label: "Status", kind: "status" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "stepNumber", label: "Step number", type: "number", required: true, defaultValue: 1 },
      { name: "title", label: "Step title", type: "text", required: true },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "icon", label: "Icon name", type: "text" },
      { name: "imageUrl", label: "Image URL", type: "url" },
      { name: "status", label: "Status", type: "select", options: activeOptions, defaultValue: "active" },
    ],
  }),
  define({
    id: "testimonials", collection: "testimonials", label: "Testimonials", singular: "Testimonial", group: "Website",
    description: "Customer reviews and social proof.", permissionView: "testimonials.manage", permissionManage: "testimonials.manage",
    titleField: "personName", searchFields: ["personName", "roleOrCompany", "quote"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "personName", label: "Customer" }, { name: "rating", label: "Rating", kind: "rating" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }],
    fields: [
      { name: "personName", label: "Customer name", type: "text", required: true },
      { name: "roleOrCompany", label: "Designation / company", type: "text" },
      { name: "quote", label: "Review", type: "textarea", required: true, span: 2 },
      { name: "rating", label: "Rating (1–5)", type: "number", defaultValue: 5 },
      { name: "portraitUrl", label: "Customer image URL", type: "url" },
      displayOrder, visible, statusDraft,
    ],
  }),
  define({
    id: "team-members", collection: "teamMembers", label: "Teams", singular: "Team member", group: "Website",
    description: "Team profiles with roles and social links.", permissionView: "teams.manage", permissionManage: "teams.manage",
    titleField: "name", searchFields: ["name", "designation"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "active",
    columns: [{ name: "name", label: "Name" }, { name: "designation", label: "Designation" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }],
    fields: [
      { name: "name", label: "Full name", type: "text", required: true },
      { name: "designation", label: "Designation", type: "text" },
      { name: "bio", label: "Description", type: "textarea", span: 2 },
      { name: "photoUrl", label: "Photograph URL", type: "url" },
      { name: "socialLinks", label: "Social links", type: "tags", hint: "Comma separated URLs." },
      displayOrder, { name: "status", label: "Status", type: "select", options: activeOptions, defaultValue: "active" },
    ],
  }),
  define({
    id: "office-locations", collection: "officeLocations", label: "Office Locations", singular: "Location", group: "Website",
    description: "Stores, offices and contact locations.", permissionView: "locations.manage", permissionManage: "locations.manage",
    titleField: "name", searchFields: ["name", "address", "email"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "active",
    columns: [{ name: "name", label: "Location" }, { name: "phone", label: "Phone" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }],
    fields: [
      { name: "name", label: "Office / store name", type: "text", required: true, span: 2 },
      { name: "address", label: "Address", type: "textarea", required: true, span: 2 },
      { name: "phone", label: "Phone", type: "text" },
      { name: "email", label: "Email", type: "email" },
      { name: "businessHours", label: "Business hours", type: "text", span: 2 },
      { name: "mapUrl", label: "Google Maps URL", type: "url", span: 2 },
      displayOrder, { name: "status", label: "Status", type: "select", options: activeOptions, defaultValue: "active" },
    ],
  }),
  define({
    id: "pages", collection: "pages", label: "Pages", singular: "Page", group: "Content",
    description: "Static website pages such as About, Contact and policies.", permissionView: "pages.manage", permissionManage: "pages.manage",
    titleField: "title", searchFields: ["title", "slug"], sortField: "updatedAt", sortDirection: "desc", statusField: "status", defaultStatus: "draft",
    slugField: "slug", uniqueNamespace: "page-slug",
    columns: [{ name: "title", label: "Page" }, { name: "slug", label: "Slug" }, { name: "status", label: "Status", kind: "status" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "title", label: "Page title", type: "text", required: true },
      { name: "slug", label: "Slug", type: "slug", required: true, hint: "Used in the page URL." },
      { name: "body", label: "Content", type: "richtext", span: 3, hint: "Sanitized HTML or Markdown. Never include executable scripts." },
      { name: "seoTitle", label: "SEO title", type: "text" },
      { name: "seoDescription", label: "SEO description", type: "textarea" },
      { name: "template", label: "Template", type: "select", options: [{ value: "default", label: "Default" }, { value: "about", label: "About" }, { value: "contact", label: "Contact" }, { value: "policy", label: "Policy" }], defaultValue: "default" },
      visible, statusDraft, scheduledAt,
    ],
  }),
  define({
    id: "blogs", collection: "blogs", label: "Blogs", singular: "Article", group: "Content",
    description: "Articles, guides and editorial content.", permissionView: "blogs.manage", permissionManage: "blogs.manage",
    titleField: "title", searchFields: ["title", "slug", "excerpt"], sortField: "updatedAt", sortDirection: "desc", statusField: "status", defaultStatus: "draft",
    slugField: "slug", uniqueNamespace: "blog-slug",
    columns: [{ name: "title", label: "Article" }, { name: "author", label: "Author" }, { name: "status", label: "Status", kind: "status" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "title", label: "Blog title", type: "text", required: true, span: 2 },
      { name: "slug", label: "Slug", type: "slug", required: true, span: 2 },
      { name: "excerpt", label: "Excerpt", type: "textarea", span: 2 },
      { name: "coverImageUrl", label: "Featured image URL", type: "url", span: 2 },
      { name: "body", label: "Content", type: "richtext", span: 3 },
      { name: "author", label: "Author", type: "text" },
      { name: "category", label: "Category", type: "text" },
      { name: "tags", label: "Tags", type: "tags", span: 2, hint: "Comma separated." },
      { name: "seoTitle", label: "SEO title", type: "text" },
      { name: "seoDescription", label: "SEO description", type: "textarea" },
      statusDraft, scheduledAt,
    ],
  }),
  define({
    id: "blog-categories", collection: "blogCategories", label: "Blog Categories", singular: "Blog category", group: "Content",
    description: "Organize editorial content into categories.", permissionView: "blogs.manage", permissionManage: "blogs.manage",
    titleField: "name", searchFields: ["name", "slug"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "active",
    slugField: "slug",
    columns: [{ name: "name", label: "Category" }, { name: "slug", label: "Slug" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }],
    fields: [
      { name: "name", label: "Category name", type: "text", required: true },
      { name: "slug", label: "Slug", type: "slug", required: true },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      displayOrder, { name: "status", label: "Status", type: "select", options: activeOptions, defaultValue: "active" },
    ],
  }),
  define({
    id: "faqs", collection: "faqs", label: "FAQs", singular: "FAQ", group: "Content",
    description: "Frequently asked questions and answers.", permissionView: "faqs.manage", permissionManage: "faqs.manage",
    titleField: "question", searchFields: ["question", "answer", "category"], sortField: "displayOrder", sortDirection: "asc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "question", label: "Question" }, { name: "category", label: "Category" }, { name: "status", label: "Status", kind: "status" }, { name: "displayOrder", label: "Order", kind: "number" }],
    fields: [
      { name: "question", label: "Question", type: "text", required: true, span: 2 },
      { name: "answer", label: "Answer", type: "richtext", required: true, span: 3 },
      { name: "category", label: "FAQ category", type: "text" },
      displayOrder, visible, statusDraft,
    ],
  }),
  define({
    id: "contact-queries", collection: "contactQueries", label: "Contact Queries", singular: "Enquiry", group: "Content",
    description: "Customer contact enquiries and support requests.", permissionView: "contact_queries.manage", permissionManage: "contact_queries.manage",
    titleField: "name", searchFields: ["name", "email", "subject", "message"], sortField: "createdAt", sortDirection: "desc", statusField: "status", defaultStatus: "new",
    columns: [{ name: "name", label: "Customer" }, { name: "email", label: "Email" }, { name: "subject", label: "Subject" }, { name: "status", label: "Status", kind: "status" }, { name: "createdAt", label: "Received", kind: "date" }],
    fields: [
      { name: "name", label: "Customer name", type: "text", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      { name: "phone", label: "Phone", type: "text" },
      { name: "subject", label: "Subject", type: "text", span: 2 },
      { name: "message", label: "Message", type: "textarea", required: true, span: 3 },
      { name: "status", label: "Status", type: "select", options: [{ value: "new", label: "New" }, { value: "in_progress", label: "In progress" }, { value: "resolved", label: "Resolved" }, { value: "closed", label: "Closed" }], defaultValue: "new" },
    ],
  }),
  define({
    id: "weekly-deals", collection: "weeklyDeals", label: "Weekly Deals", singular: "Deal", group: "Marketing",
    description: "Time-boxed product deals with promotional pricing.", permissionView: "weekly_deals.manage", permissionManage: "weekly_deals.manage",
    titleField: "title", searchFields: ["title"], sortField: "createdAt", sortDirection: "desc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "title", label: "Deal" }, { name: "dealPriceMinor", label: "Deal price", kind: "money" }, { name: "status", label: "Status", kind: "status" }, { name: "endsAt", label: "Ends", kind: "date" }],
    fields: [
      { name: "title", label: "Deal title", type: "text", required: true, span: 2 },
      { name: "productIds", label: "Products", type: "tags", span: 2, hint: "Comma separated product IDs." },
      { name: "dealPriceMinor", label: "Deal price", type: "money" },
      { name: "imageUrl", label: "Promotional image URL", type: "url" },
      { name: "startsAt", label: "Starts at", type: "datetime" },
      { name: "endsAt", label: "Ends at", type: "datetime" },
      statusDraft,
    ],
  }),
  define({
    id: "promotions", collection: "promotions", label: "Promotions", singular: "Promotion", group: "Marketing",
    description: "Automatic promotions for products or categories.", permissionView: "promotions.manage", permissionManage: "promotions.manage",
    titleField: "name", searchFields: ["name", "description"], sortField: "createdAt", sortDirection: "desc", statusField: "status", defaultStatus: "draft",
    columns: [{ name: "name", label: "Promotion" }, { name: "targetType", label: "Target" }, { name: "status", label: "Status", kind: "status" }, { name: "endsAt", label: "Ends", kind: "date" }],
    fields: [
      { name: "name", label: "Promotion name", type: "text", required: true, span: 2 },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "discountType", label: "Discount type", type: "select", options: [{ value: "percentage", label: "Percentage" }, { value: "fixed", label: "Fixed amount" }], defaultValue: "percentage" },
      { name: "percentOffBps", label: "Percentage off (%)", type: "percent" },
      { name: "amountOffMinor", label: "Amount off", type: "money" },
      { name: "targetType", label: "Target", type: "select", options: [{ value: "all", label: "All products" }, { value: "products", label: "Selected products" }, { value: "categories", label: "Selected categories" }], defaultValue: "all" },
      { name: "targetIds", label: "Target IDs", type: "tags", span: 2 },
      { name: "startsAt", label: "Starts at", type: "datetime" },
      { name: "endsAt", label: "Ends at", type: "datetime" },
      statusDraft,
    ],
  }),
  define({
    id: "reviews", collection: "productReviews", label: "Reviews", singular: "Review", group: "Marketing",
    description: "Moderate customer product reviews.", permissionView: "reviews.moderate", permissionManage: "reviews.moderate",
    titleField: "title", searchFields: ["title", "customerName", "body", "productId"], sortField: "createdAt", sortDirection: "desc", statusField: "status", defaultStatus: "pending",
    columns: [{ name: "title", label: "Review" }, { name: "customerName", label: "Customer" }, { name: "rating", label: "Rating", kind: "rating" }, { name: "status", label: "Status", kind: "status" }, { name: "createdAt", label: "Submitted", kind: "date" }],
    fields: [
      { name: "productId", label: "Product ID", type: "text", required: true },
      { name: "customerName", label: "Customer name", type: "text", required: true },
      { name: "rating", label: "Rating (1–5)", type: "number", required: true, defaultValue: 5 },
      { name: "title", label: "Review title", type: "text", span: 2 },
      { name: "body", label: "Review text", type: "textarea", span: 2 },
      { name: "status", label: "Moderation status", type: "select", options: [{ value: "pending", label: "Pending" }, { value: "approved", label: "Approved" }, { value: "rejected", label: "Rejected" }], defaultValue: "pending" },
    ],
  }),
  define({
    id: "subscribers", collection: "newsletterSubscribers", label: "Subscribers", singular: "Subscriber", group: "Marketing",
    description: "Newsletter subscribers and consent status.", permissionView: "subscribers.manage", permissionManage: "subscribers.manage",
    titleField: "email", searchFields: ["email", "name"], sortField: "createdAt", sortDirection: "desc", statusField: "status", defaultStatus: "subscribed",
    columns: [{ name: "email", label: "Email" }, { name: "name", label: "Name" }, { name: "status", label: "Status", kind: "status" }, { name: "createdAt", label: "Joined", kind: "date" }],
    fields: [
      { name: "email", label: "Email", type: "email", required: true },
      { name: "name", label: "Name", type: "text" },
      { name: "source", label: "Source", type: "text" },
      { name: "status", label: "Status", type: "select", options: [{ value: "subscribed", label: "Subscribed" }, { value: "unsubscribed", label: "Unsubscribed" }], defaultValue: "subscribed" },
    ],
  }),
  define({
    id: "navigation-menus", collection: "navigationMenus", label: "Navigation", singular: "Menu", group: "Website",
    description: "Header and footer navigation menus.", permissionView: "navigation.manage", permissionManage: "navigation.manage",
    titleField: "name", searchFields: ["name", "location"], sortField: "createdAt", sortDirection: "desc", statusField: "status", defaultStatus: "active",
    columns: [{ name: "name", label: "Menu" }, { name: "location", label: "Location" }, { name: "status", label: "Status", kind: "status" }, { name: "updatedAt", label: "Updated", kind: "date" }],
    fields: [
      { name: "name", label: "Menu name", type: "text", required: true },
      { name: "location", label: "Location", type: "select", options: [{ value: "header", label: "Header" }, { value: "footer", label: "Footer" }, { value: "mobile", label: "Mobile" }], defaultValue: "header" },
      { name: "itemsJson", label: "Menu items (JSON)", type: "textarea", span: 3, hint: 'Array of items: [{"label":"Shop","href":"/shop","children":[]}].' },
      { name: "status", label: "Status", type: "select", options: activeOptions, defaultValue: "active" },
    ],
  }),
];

export const contentModuleMap: Record<string, ContentModuleDef> = Object.fromEntries(contentModules.map((module) => [module.id, module]));
export const contentModuleIds = contentModules.map((module) => module.id);

export function getContentModule(id: string): ContentModuleDef | undefined {
  return contentModuleMap[id];
}
