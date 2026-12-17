export interface StorefrontImage {
  url: string;
  alt: string;
}

export interface StorefrontVariantAttribute {
  attributeId: string;
  valueKey: string;
  label: string;
}

export interface StorefrontVariant {
  id: string;
  sku: string;
  attributes: StorefrontVariantAttribute[];
  mrpMinor: number;
  sellingPriceMinor: number;
  currency: string;
  imageUrl: string | null;
}

export interface StorefrontOptionValue {
  valueKey: string;
  label: string;
}

export interface StorefrontOption {
  attributeId: string;
  label: string;
  values: StorefrontOptionValue[];
}

export interface StorefrontProduct {
  id: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  featured: boolean;
  tags: string[];
  categoryIds: string[];
  collectionIds: string[];
  priceMinor: number;
  compareAtMinor: number | null;
  currency: string;
  image: string | null;
  images: StorefrontImage[];
  variants: StorefrontVariant[];
  options: StorefrontOption[];
  specifications: Record<string, string | number | boolean | string[]>;
  createdAt: string;
}

export interface StorefrontCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string | null;
  productCount: number;
}

export interface StorefrontCollection {
  id: string;
  name: string;
  slug: string;
  description: string;
  bannerUrl: string | null;
  featured: boolean;
  productIds: string[];
}

export interface StorefrontHeroSlide {
  heading: string;
  subheading: string;
  description: string;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  ctaText: string;
  ctaUrl: string;
}

export interface StorefrontFeature {
  title: string;
  description: string;
  icon: string;
}

export interface StorefrontTestimonial {
  personName: string;
  roleOrCompany: string;
  quote: string;
  rating: number;
  portraitUrl: string | null;
}

export interface StorefrontBlogSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  coverImageUrl: string | null;
  author: string;
  category: string;
  publishedAt: string;
}

export interface StorefrontPage {
  title: string;
  slug: string;
  body: string;
  seoTitle?: string;
  seoDescription?: string;
}

export interface StorefrontShell {
  storeName: string;
  currency: string;
  locale: string;
  timeZone: string;
  available: boolean;
}

export interface StorefrontHomeData {
  shell: StorefrontShell;
  hero: StorefrontHeroSlide | null;
  categories: StorefrontCategory[];
  newArrivals: StorefrontProduct[];
  featured: StorefrontProduct[];
  collections: StorefrontCollection[];
  features: StorefrontFeature[];
  testimonials: StorefrontTestimonial[];
  posts: StorefrontBlogSummary[];
}

export interface CartLine {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantLabel: string;
  sku: string;
  imageUrl: string | null;
  unitPriceMinor: number;
  currency: string;
  quantity: number;
}
