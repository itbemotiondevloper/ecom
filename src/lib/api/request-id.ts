import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";

const requestIdPattern = /^[a-zA-Z0-9._-]{1,100}$/;

export function getRequestId(request: NextRequest): string {
  const supplied = request.headers.get("x-request-id");
  return supplied && requestIdPattern.test(supplied) ? supplied : randomUUID();
}
