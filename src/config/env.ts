import "server-only";
import { z } from "zod";

const optionalNonEmpty = z.string().trim().min(1).optional();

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
  SESSION_COOKIE_NAME: z.string().default("__Host-bemotion-session"),
  SESSION_DURATION_SECONDS: z.coerce.number().int().positive().default(432000),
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
  return env;
}
