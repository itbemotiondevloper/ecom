import "server-only";
import { ZodError } from "zod";
import { AppError } from "@/lib/api/errors";
import { failure } from "@/lib/api/response";

export function handleApiError(error: unknown, requestId: string) {
  if (error instanceof ZodError) return failure("VALIDATION_ERROR", "The request is invalid", requestId, 400, error.flatten());
  if (error instanceof AppError) return failure(error.code, error.message, requestId, error.status, error.details);
  console.error(JSON.stringify({ level: "error", requestId, message: "Unhandled API error" }));
  return failure("INTERNAL_ERROR", "An unexpected error occurred", requestId, 500);
}
