import "server-only";
import { AppError } from "@/lib/api/errors";

export class DocumentValidationError extends Error {
  constructor(public readonly collection: string, public readonly documentId: string) {
    super(`Stored document failed schema validation in ${collection}/${documentId}`);
    this.name = "DocumentValidationError";
  }
}

export class DatabaseConflictError extends Error {
  constructor(message: string, public readonly code: "ALREADY_EXISTS" | "UNIQUE_KEY_CONFLICT" | "LEASE_HELD" | "NOT_FOUND") {
    super(message);
    this.name = "DatabaseConflictError";
  }
}

export function mapRepositoryError(error: unknown): AppError {
  if (error instanceof DatabaseConflictError) {
    const status = error.code === "NOT_FOUND" ? 404 : 409;
    return new AppError(error.code, error.message, status);
  }
  if (error instanceof DocumentValidationError) {
    console.error(JSON.stringify({ level: "error", type: "stored_document_validation", collection: error.collection, documentId: error.documentId }));
    return new AppError("DATA_INTEGRITY_ERROR", "A stored record could not be read", 500);
  }
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "unknown";
  if (code === "not-found" || code === "5") return new AppError("NOT_FOUND", "The requested record was not found", 404);
  if (code === "already-exists" || code === "6" || code === "aborted" || code === "10") return new AppError("CONFLICT", "The operation conflicts with current data", 409);
  if (["unavailable", "deadline-exceeded", "resource-exhausted", "4", "8", "14"].includes(code)) return new AppError("DATABASE_UNAVAILABLE", "The database is temporarily unavailable", 503);
  console.error(JSON.stringify({ level: "error", type: "repository_error", code }));
  return new AppError("DATABASE_ERROR", "A database operation failed", 500);
}
