import "server-only";
import { z } from "zod";
import { firestoreTimestampSchema } from "@/server/db/schemas/common";

export const customerStatuses = ["active", "inactive", "blocked"] as const;

export const customerProfileDocumentSchema = z.object({
  authUid: z.string().max(150).nullable().default(null),
  email: z.string().max(254).default(""),
  displayName: z.string().max(180).default(""),
  phone: z.string().max(40).default(""),
  status: z.enum(customerStatuses).default("active"),
  tags: z.array(z.string().max(80)).max(50).default([]),
  notes: z.string().max(5000).default(""),
  marketingOptIn: z.boolean().default(false),
  schemaVersion: z.number().int().min(1).default(1),
  createdAt: firestoreTimestampSchema,
  updatedAt: firestoreTimestampSchema,
  createdBy: z.string().max(150).default("system"),
  updatedBy: z.string().max(150).default("system"),
  deletedAt: firestoreTimestampSchema.nullable().optional(),
  deletedBy: z.string().max(150).nullable().optional(),
});

export const customerAddressSchema = z.object({
  label: z.string().trim().min(1).max(80),
  fullName: z.string().trim().max(180).default(""),
  phone: z.string().trim().max(40).default(""),
  line1: z.string().trim().min(1).max(300),
  line2: z.string().trim().max(300).default(""),
  city: z.string().trim().min(1).max(120),
  state: z.string().trim().max(120).default(""),
  postalCode: z.string().trim().min(1).max(30),
  country: z.string().trim().min(1).max(120).default("India"),
  isDefaultBilling: z.boolean().default(false),
  isDefaultShipping: z.boolean().default(false),
}).strict();

export const customerCreateSchema = z.object({
  email: z.string().trim().email().max(254),
  displayName: z.string().trim().min(1).max(180),
  phone: z.string().trim().max(40).default(""),
  status: z.enum(customerStatuses).default("active"),
  tags: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  notes: z.string().max(5000).default(""),
  marketingOptIn: z.boolean().default(false),
  addresses: z.array(customerAddressSchema).max(20).default([]),
}).strict();

export const customerAddressWriteSchema = customerAddressSchema;

export const customerUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(180),
  phone: z.string().trim().max(40).default(""),
  status: z.enum(customerStatuses).default("active"),
  tags: z.array(z.string().trim().min(1).max(80)).max(50).default([]),
  notes: z.string().max(5000).default(""),
  marketingOptIn: z.boolean().default(false),
}).strict();
