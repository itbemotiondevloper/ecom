import { NextRequest } from "next/server";
import { AppError } from "@/lib/api/errors";
import { pageQuerySchema } from "@/lib/validation/admin-api";
import { apiResponse } from "@/server/security/api-handler";
import { requireSessionCsrf } from "@/server/security/request-guards";
import { consumeRateLimit, requireRateLimit } from "@/server/security/rate-limit";
import { requirePermission } from "@/server/services/admin-auth";
import { listMedia, mediaConfiguration, uploadMedia } from "@/server/services/media-library";

export const runtime = "nodejs";
const maxRequestBytes = 10_500_000;

async function boundedFormData(request: NextRequest): Promise<FormData> {
  if (!request.body) throw new AppError("VALIDATION_ERROR", "A file is required", 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxRequestBytes) { await reader.cancel(); throw new AppError("PAYLOAD_TOO_LARGE", "Upload exceeds 10 MB", 413); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new Request(request.url, { method: "POST", headers: { "content-type": request.headers.get("content-type") ?? "" }, body: bytes }).formData();
}

export function GET(request: NextRequest) {
  return apiResponse(request, async () => {
    await requirePermission(request, "media.view");
    const query = pageQuerySchema.parse(Object.fromEntries(request.nextUrl.searchParams.entries()));
    return { data: { ...(await listMedia(query)), configuration: mediaConfiguration() } };
  });
}

export function POST(request: NextRequest) {
  return apiResponse(request, async (requestId) => {
    requireSessionCsrf(request);
    const actor = await requirePermission(request, "media.upload");
    requireRateLimit(await consumeRateLimit("admin.media.upload", actor.uid, { limit: 30, windowSeconds: 3600 }));
    const form = await boundedFormData(request);
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("VALIDATION_ERROR", "Choose a file to upload", 400);
    return { data: await uploadMedia(file, actor.uid, requestId), status: 201 };
  });
}
