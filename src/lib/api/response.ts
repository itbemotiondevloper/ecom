import { NextResponse } from "next/server";

export type ApiSuccess<T> = { success: true; data: T; meta?: Record<string, unknown>; requestId: string };
export type ApiFailure = { success: false; error: { code: string; message: string; details?: unknown }; requestId: string };

export function success<T>(data: T, requestId: string, status = 200, meta?: Record<string, unknown>) {
  const body: ApiSuccess<T> = { success: true, data, requestId, ...(meta ? { meta } : {}) };
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function failure(code: string, message: string, requestId: string, status = 500, details?: unknown) {
  const body: ApiFailure = { success: false, error: { code, message, ...(details ? { details } : {}) }, requestId };
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
