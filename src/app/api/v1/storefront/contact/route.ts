import { FieldValue } from "firebase-admin/firestore";
import { NextRequest } from "next/server";
import { z } from "zod";
import { validateJson } from "@/lib/api/validate";
import { getDatabase } from "@/server/db/firestore";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";

export const runtime = "nodejs";

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(40).default(""),
  subject: z.string().trim().min(2).max(180),
  message: z.string().trim().min(5).max(4000),
}).strict();

export function POST(request: NextRequest) {
  return apiResponse(request, async () => {
    verifyStorefrontOrigin(request);
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "anonymous";
    requireRateLimit(await consumeRateLimit("storefront.contact", ip, { limit: 10, windowSeconds: 3600 }));
    const body = await validateJson(request, contactSchema);
    const ref = getDatabase().collection("contactQueries").doc();
    await ref.set({
      schemaVersion: 1,
      ...body,
      status: "new",
      internalNotes: "",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { id: ref.id }, status: 201 };
  });
}
