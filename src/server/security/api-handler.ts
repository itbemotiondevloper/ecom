import "server-only";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { AppError } from "@/lib/api/errors";
import { handleApiError } from "@/lib/api/handle-error";
import { success } from "@/lib/api/response";
import { getRequestId } from "@/lib/api/request-id";

export async function apiResponse<T>(request: NextRequest, handler: (requestId: string) => Promise<{ data: T; status?: number; meta?: Record<string, unknown> } | NextResponse>) {
  const requestId = getRequestId(request);
  try {
    const result = await handler(requestId);
    if (result instanceof NextResponse) return result;
    const response = success(result.data, requestId, result.status, result.meta);
    response.headers.set("X-Request-ID", requestId);
    return response;
  } catch (error) {
    const response = handleApiError(error, requestId);
    const retryAfter = error instanceof AppError && error.code === "RATE_LIMITED" && "retryAfterSeconds" in error ? Number(error.retryAfterSeconds) : undefined;
    if (retryAfter && Number.isFinite(retryAfter)) response.headers.set("Retry-After", String(Math.max(1, Math.floor(retryAfter))));
    response.headers.set("X-Request-ID", requestId);
    return response;
  }
}
