"use client";

export interface ClientApiSuccess<T> { success: true; data: T; meta?: Record<string, unknown>; requestId: string; }
export interface ClientApiFailure { success: false; error: { code: string; message: string; details?: unknown }; requestId: string; }

function fieldErrorsFrom(details: unknown): Record<string, string[]> {
  if (!details || typeof details !== "object") return {};
  const fieldErrors = (details as { fieldErrors?: unknown }).fieldErrors;
  if (!fieldErrors || typeof fieldErrors !== "object") return {};
  const result: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages)) {
      const text = messages.filter((message): message is string => typeof message === "string");
      if (text.length > 0) result[field] = text;
    }
  }
  return result;
}

/** Preserves the API error code and Zod field errors while remaining a normal Error for existing callers. */
export class ApiError extends Error {
  readonly code: string;
  readonly details?: unknown;
  readonly fieldErrors: Record<string, string[]>;

  constructor(failure: ClientApiFailure) {
    super(failure.error.message);
    this.name = "ApiError";
    this.code = failure.error.code;
    this.details = failure.error.details;
    this.fieldErrors = fieldErrorsFrom(failure.error.details);
  }
}

function csrfValue(): string | null {
  const entry = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("bemotion-csrf="));
  return entry ? decodeURIComponent(entry.slice("bemotion-csrf=".length)) : null;
}

async function refreshCsrf(): Promise<void> {
  const response = await fetch("/api/v1/auth/csrf", { method: "GET", credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("Could not initialize a secure request. Refresh the page and try again.");
}

export async function apiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    if (!csrfValue()) await refreshCsrf();
    const token = csrfValue();
    if (!token) throw new Error("Could not initialize a secure request. Refresh the page and try again.");
    headers.set("X-CSRF-Token", token);
  }
  headers.set("Accept", "application/json");
  const response = await fetch(url, { ...init, method, headers, credentials: "same-origin", cache: "no-store" });
  const body = await response.json() as ClientApiSuccess<T> | ClientApiFailure;
  if (!response.ok || !body.success) {
    throw body.success
      ? new ApiError({ success: false, error: { code: "REQUEST_FAILED", message: "Request failed" }, requestId: body.requestId })
      : new ApiError(body);
  }
  return body.data;
}

/** Uploads a file with real byte progress while preserving the same CSRF contract as apiFetch. */
export async function apiUpload<T>(url: string, file: File, onProgress?: (percent: number) => void): Promise<T> {
  if (!csrfValue()) await refreshCsrf();
  const token = csrfValue();
  if (!token) throw new Error("Could not initialize a secure request. Refresh the page and try again.");
  const form = new FormData();
  form.set("file", file);
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("X-CSRF-Token", token);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onerror = () => reject(new Error("The upload could not be completed. Check your connection and try again."));
    xhr.onload = () => {
      let body: ClientApiSuccess<T> | ClientApiFailure;
      try { body = JSON.parse(xhr.responseText) as ClientApiSuccess<T> | ClientApiFailure; }
      catch { reject(new Error("The server returned an invalid response.")); return; }
      if (xhr.status < 200 || xhr.status >= 300 || !body.success) {
        reject(body.success
          ? new ApiError({ success: false, error: { code: "UPLOAD_FAILED", message: "Upload failed" }, requestId: body.requestId })
          : new ApiError(body));
        return;
      }
      onProgress?.(100);
      resolve(body.data);
    };
    xhr.send(form);
  });
}
