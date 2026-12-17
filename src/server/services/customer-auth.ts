import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getServerEnv } from "@/config/env";
import { AppError } from "@/lib/api/errors";
import { getDatabase } from "@/server/db/firestore";
import { hashPassword, verifyPassword } from "@/server/security/password";

export interface CurrentCustomer {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  sessionDigest: string;
}

export function customerSessionCookieName(): string {
  return process.env.NODE_ENV === "production" ? "__Host-bemotion-customer-session" : "bemotion-customer-session";
}

export function hashCustomerSession(cookieValue: string): string {
  return createHash("sha256").update(cookieValue, "utf8").digest("hex");
}

export const customerRegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(5).max(40).optional().default(""),
  password: z.string().min(8).max(256),
}).strict();

export const customerLoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(256),
}).strict();

export async function registerCustomer(input: unknown): Promise<{ cookie: string; expiresAt: Date; customer: CurrentCustomer }> {
  const parsed = customerRegisterSchema.parse(input);
  const email = parsed.email.trim().normalize("NFKC");
  const normalizedEmail = email.toLowerCase();
  const db = getDatabase();

  const existing = await db.collection("customers").where("normalizedEmail", "==", normalizedEmail).limit(1).get();
  if (!existing.empty) {
    throw new AppError("CONFLICT", "An account with this email address already exists.", 409);
  }

  const customerId = randomUUID().replaceAll("-", "");
  const passwordHash = hashPassword(parsed.password);
  const durationMs = getServerEnv().SESSION_DURATION_SECONDS * 1000;
  const cookie = `${customerId}.${randomBytes(32).toString("base64url")}`;
  const sessionDigest = hashCustomerSession(cookie);
  const expiresAt = new Date(Date.now() + durationMs);

  await db.runTransaction(async (tx) => {
    const check = await tx.get(db.collection("customers").where("normalizedEmail", "==", normalizedEmail).limit(1));
    if (!check.empty) {
      throw new AppError("CONFLICT", "An account with this email address already exists.", 409);
    }
    tx.create(db.collection("customers").doc(customerId), {
      schemaVersion: 1,
      fullName: parsed.fullName,
      email,
      normalizedEmail,
      phone: parsed.phone,
      passwordHash,
      status: "active",
      tags: [],
      notes: "",
      marketingOptIn: false,
      wishlistProductIds: [],
      cartItems: [],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.create(db.collection("customerSessions").doc(sessionDigest), {
      schemaVersion: 1,
      customerId,
      status: "active",
      expiresAt: Timestamp.fromDate(expiresAt),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return {
    cookie,
    expiresAt,
    customer: { id: customerId, email, fullName: parsed.fullName, phone: parsed.phone, sessionDigest },
  };
}

export async function loginCustomer(input: unknown): Promise<{ cookie: string; expiresAt: Date; customer: CurrentCustomer }> {
  const parsed = customerLoginSchema.parse(input);
  const normalizedEmail = parsed.email.trim().normalize("NFKC").toLowerCase();
  const db = getDatabase();

  const snap = await db.collection("customers").where("normalizedEmail", "==", normalizedEmail).limit(1).get();
  const doc = snap.docs[0];
  if (!doc) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }
  const data = doc.data() as Record<string, unknown>;
  if (data.status !== "active" || typeof data.passwordHash !== "string" || !verifyPassword(parsed.password, data.passwordHash)) {
    throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
  }

  const durationMs = getServerEnv().SESSION_DURATION_SECONDS * 1000;
  const cookie = `${doc.id}.${randomBytes(32).toString("base64url")}`;
  const sessionDigest = hashCustomerSession(cookie);
  const expiresAt = new Date(Date.now() + durationMs);

  await db.collection("customerSessions").doc(sessionDigest).set({
    schemaVersion: 1,
    customerId: doc.id,
    status: "active",
    expiresAt: Timestamp.fromDate(expiresAt),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return {
    cookie,
    expiresAt,
    customer: {
      id: doc.id,
      email: String(data.email ?? ""),
      fullName: String(data.fullName ?? ""),
      phone: String(data.phone ?? ""),
      sessionDigest,
    },
  };
}

export async function getCurrentCustomer(request: NextRequest): Promise<CurrentCustomer | null> {
  const cookieValue = request.cookies.get(customerSessionCookieName())?.value;
  if (!cookieValue) return null;
  const sep = cookieValue.indexOf(".");
  const customerId = sep > 0 ? cookieValue.slice(0, sep) : "";
  if (!/^[A-Za-z0-9_-]{1,150}$/.test(customerId)) return null;

  const digest = hashCustomerSession(cookieValue);
  const db = getDatabase();
  const [custSnap, sessSnap] = await Promise.all([
    db.collection("customers").doc(customerId).get(),
    db.collection("customerSessions").doc(digest).get(),
  ]);
  if (!custSnap.exists || !sessSnap.exists) return null;
  const cust = custSnap.data() as Record<string, unknown>;
  const sess = sessSnap.data() as Record<string, unknown>;
  const expiresAt = sess.expiresAt instanceof Timestamp ? sess.expiresAt.toMillis() : 0;
  if (cust.status !== "active" || sess.status !== "active" || sess.customerId !== customerId || expiresAt <= Date.now()) {
    return null;
  }
  return {
    id: customerId,
    email: String(cust.email ?? ""),
    fullName: String(cust.fullName ?? ""),
    phone: String(cust.phone ?? ""),
    sessionDigest: digest,
  };
}

export async function requireAuthenticatedCustomer(request: NextRequest): Promise<CurrentCustomer> {
  const customer = await getCurrentCustomer(request);
  if (!customer) throw new AppError("UNAUTHENTICATED", "Please sign in to your account.", 401);
  return customer;
}

export async function logoutCustomer(request: NextRequest): Promise<void> {
  const cookieValue = request.cookies.get(customerSessionCookieName())?.value;
  if (!cookieValue) return;
  const digest = hashCustomerSession(cookieValue);
  const ref = getDatabase().collection("customerSessions").doc(digest);
  const snap = await ref.get();
  if (snap.exists) {
    await ref.update({ status: "revoked", updatedAt: FieldValue.serverTimestamp() });
  }
}
