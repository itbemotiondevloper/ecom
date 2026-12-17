import "server-only";
import { z } from "zod";

const optionalNonEmpty = z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value, z.string().trim().min(1).optional());

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  FIREBASE_PROJECT_ID: optionalNonEmpty,
  GOOGLE_APPLICATION_CREDENTIALS: optionalNonEmpty,
  FIREBASE_ADMIN_CLIENT_EMAIL: z.string().email().optional(),
  FIREBASE_ADMIN_PRIVATE_KEY: optionalNonEmpty,
  FIREBASE_AUTH_EMULATOR_HOST: optionalNonEmpty,
  FIRESTORE_EMULATOR_HOST: optionalNonEmpty,
  CLOUDINARY_CLOUD_NAME: optionalNonEmpty,
  CLOUDINARY_API_KEY: optionalNonEmpty,
  CLOUDINARY_API_SECRET: optionalNonEmpty,
  RAZORPAY_KEY_ID: optionalNonEmpty,
  RAZORPAY_KEY_SECRET: optionalNonEmpty,
  RAZORPAY_WEBHOOK_SECRET: optionalNonEmpty,
  SHIPPING_PROVIDER: optionalNonEmpty,
  SHIPPING_API_KEY: optionalNonEmpty,
  SHIPPING_WEBHOOK_SECRET: optionalNonEmpty,
  SESSION_COOKIE_NAME: z.string().default("__Host-bemotion-session"),
  SESSION_DURATION_SECONDS: z.coerce.number().int().min(300).max(1_209_600).default(28_800),
  SESSION_COOKIE_SECRET: optionalNonEmpty,
});

export function getServerEnv() {
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) throw new Error("Invalid server environment configuration");
  const env = parsed.data;
  if (Boolean(env.FIREBASE_ADMIN_CLIENT_EMAIL) !== Boolean(env.FIREBASE_ADMIN_PRIVATE_KEY)) {
    throw new Error("Firebase Admin client email and private key must be configured together");
  }
  if (env.FIREBASE_ADMIN_CLIENT_EMAIL && !env.FIREBASE_PROJECT_ID) {
    throw new Error("FIREBASE_PROJECT_ID is required when explicit Firebase Admin credentials are configured");
  }
  if (env.NODE_ENV === "production" && (!env.SESSION_COOKIE_SECRET || env.SESSION_COOKIE_SECRET.length < 32)) {
    throw new Error("SESSION_COOKIE_SECRET must contain at least 32 characters in production");
  }
  if (env.SESSION_COOKIE_SECRET && env.SESSION_COOKIE_SECRET.length < 32) {
    throw new Error("SESSION_COOKIE_SECRET must contain at least 32 characters when configured");
  }
  if (env.FIREBASE_AUTH_EMULATOR_HOST && env.NODE_ENV === "production") throw new Error("Firebase Auth emulator is forbidden in production");
  if (env.FIREBASE_PROJECT_ID && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && env.FIREBASE_PROJECT_ID !== process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && !env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error("Server and client Firebase project IDs must match");
  }
  return env;
}
