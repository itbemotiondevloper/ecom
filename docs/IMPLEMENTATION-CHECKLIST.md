# BeMotion Commerce — Implementation & QA Checklist

## Phase A — Remaining Critical Commerce Bugs
- [x] **Product Publishing HTTP 400**: Fixed `productDocumentSchema` `.passthrough()` in `src/server/db/schemas/catalog.ts`. Browser Verified on `QA-20261217 Simple Tee` & `QA-20261217 Variable Hoodie`.
- [ ] **Cancellation Stock Restoration**: Verify `BM-...` manual & storefront COD order cancellation restores stock (`20 -> 18 -> 20`) and duplicate cancellation is idempotent.
- [ ] **Inventory Movement HTTP 500**: Verify `/api/v1/admin/inventory/[id]/movements` returns 200.
- [ ] **Checkout Idempotency & Distinct Orders**: Verify subsequent distinct orders from the same browser session generate new `idempotencyKey`s.

## Phase B — Complete Customer Functionality
- [ ] **Wishlist UI**: Product card + PDP heart toggle, `/account` Wishlist tab, Firestore persistence.
- [ ] **Persistent Authenticated Cart**: Firestore-backed cart + guest cart merge on login.
- [ ] **Customer Order Details & Ownership**: `/account/orders/[id]` page + strict ownership check.
- [ ] **Profile & Address Editing**: Full edit/delete/default address & checkout address selector.

## Phase C — Dynamic Website Branding & CMS
- [ ] **Dynamic Branding**: Store name, logo, favicon, brand colours, contact info, social links from `storeSettings`.
- [ ] **Dynamic Homepage Sections & Hero**: Render from `homepageSections` & `heroSlider` in configured order.
- [ ] **Dynamic Header, Announcement Bar & Footer**: Render from `navigationMenus` & `storeSettings`.
- [ ] **CMS Pages**: About, Contact, Blogs, FAQs, Testimonials, Teams, Locations, Features, Process steps.

## Phase D — Enquiries, Marketing & SEO
- [ ] **Public Contact Form**: `/p/contact` / `/contact` submitting to `contactQueries` + admin view.
- [x] **SEO Sitemap & Robots**: Implemented `src/app/sitemap.ts` and `src/app/robots.ts`.

## Phase E — Firebase Indexes & Final Verification
- [ ] **Firestore Indexes**: Audit & deploy any missing composite indexes in `ecom-592ad`.
- [ ] **Final Checks**: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build -- --webpack`.
