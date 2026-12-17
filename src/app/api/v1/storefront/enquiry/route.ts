import { NextRequest } from "next/server";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { z } from "zod";
import { AppError } from "@/lib/api/errors";
import { validateJson } from "@/lib/api/validate";
import { apiResponse } from "@/server/security/api-handler";
import { verifyStorefrontOrigin } from "@/server/security/csrf";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { getDatabase } from "@/server/db/firestore";

export const runtime = "nodejs";

const enquirySchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().max(32).default(""),
  message: z.string().trim().max(2000).default(""),
  items: z.array(z.object({
    slug: z.string().trim().min(1).max(200),
    name: z.string().trim().min(1).max(200),
    sku: z.string().trim().max(80).default(""),
    quantity: z.number().int().min(1).max(99),
    unitPriceMinor: z.number().int().min(0).max(1_000_000_000),
  }).strict()).min(1).max(20),
}).strict();

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    verifyStorefrontOrigin(request);
    const identity = (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() || "anonymous";
    requireRateLimit(await consumeRateLimit("storefront.enquiry", identity, { limit: 5, windowSeconds: 3600 }));
    const body = await validateJson(request, enquirySchema);
    const totalMinor = body.items.reduce((sum, item) => sum + item.quantity * item.unitPriceMinor, 0);
    const reference = getFirestore().collection("contactQueries").doc().id;
    await getDatabase().collection("contactQueries").doc(reference).create({
      schemaVersion: 1,
      name: body.name,
      email: body.email,
      phone: body.phone,
      message: body.message,
      source: "storefront-cart",
      status: "new",
      referenceId: reference,
      itemCount: body.items.reduce((sum, item) => sum + item.quantity, 0),
      totalMinor,
      currency: "INR",
      items: body.items.map((item) => ({ slug: item.slug, name: item.name, sku: item.sku, quantity: item.quantity, unitPriceMinor: item.unitPriceMinor })),
      requestId,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { data: { received: true, reference }, status: 201 };
  });
}
