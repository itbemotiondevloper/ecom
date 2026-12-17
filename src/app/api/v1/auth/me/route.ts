import type { NextRequest } from "next/server";
import { apiResponse } from "@/server/security/api-handler";
import { requireAuthenticatedAdmin, formatAdmin } from "@/server/services/admin-auth";

export const runtime = "nodejs";
export function GET(request: NextRequest) {
  return apiResponse(request, async () => ({ data: formatAdmin(await requireAuthenticatedAdmin(request)) }));
}
