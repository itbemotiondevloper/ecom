import { NextRequest } from "next/server";
import { getRequestId } from "@/lib/api/request-id";
import { success } from "@/lib/api/response";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  return success({ status: "ok", service: "bemotion-commerce-api", timestamp: new Date().toISOString() }, getRequestId(request));
}
