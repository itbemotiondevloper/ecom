import "server-only";
import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import type { UploadApiResponse } from "cloudinary";
import { AppError } from "@/lib/api/errors";
import { getServerEnv } from "@/config/env";
import { getCloudinary } from "@/lib/cloudinary/server";
import { getDatabase } from "@/server/db/firestore";
import { queryPage } from "@/server/db/pagination";
import { mediaAssetDocumentSchema, mediaAssetWriteSchema, mediaUpdateSchema } from "@/server/db/schemas/media";
import { appendAuditLog } from "@/server/repositories/audit-logs";

const maxBytes = 10_000_000;
const allowedTypes = new Map([
  ["image/jpeg", { resource: "image" as const, format: "jpg" }],
  ["image/png", { resource: "image" as const, format: "png" }],
  ["image/webp", { resource: "image" as const, format: "webp" }],
  ["video/mp4", { resource: "video" as const, format: "mp4" }],
]);

export function mediaConfiguration() {
  const env = getServerEnv();
  return { configured: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) };
}

export async function listMedia(options: { limit: number; cursor?: string }) {
  const page = await queryPage(getDatabase().collection("mediaAssets"), mediaAssetDocumentSchema, {
    ...options, sortField: "createdAt", direction: "desc", allowedSortFields: ["createdAt"], allowedFilters: [],
  });
  return { items: page.items.map(({ id, data }) => ({ id, secureUrl: data.secureUrl, originalFilename: data.originalFilename, resourceType: data.resourceType, bytes: data.bytes, altText: data.altText, tags: data.tags, uploadStatus: data.uploadStatus, deletedAt: data.deletedAt ? data.deletedAt.toDate().toISOString() : null, createdAt: data.createdAt.toDate().toISOString() })), nextCursor: page.nextCursor };
}

export async function uploadMedia(file: File, actorId: string, requestId: string) {  const kind = allowedTypes.get(file.type);
  if (!kind || !file.size || file.size > maxBytes) throw new AppError("VALIDATION_ERROR", "Choose a JPG, PNG, WebP or MP4 file up to 10 MB", 400);
  if (!mediaConfiguration().configured) throw new AppError("CONFIGURATION_REQUIRED", "Cloudinary is not configured", 503);
  const cloudinary = getCloudinary();
  const bytes = Buffer.from(await file.arrayBuffer());
  let uploaded: UploadApiResponse;
  try {
    uploaded = await new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream({ folder: "bemotion/media", resource_type: kind.resource, allowed_formats: [kind.format], max_file_size: maxBytes, overwrite: false, unique_filename: true }, (error, result) => {
        if (error || !result) reject(error ?? new Error("Upload failed")); else resolve(result);
      });
      stream.end(bytes);
    });
  } catch {
    throw new AppError("UPLOAD_FAILED", "Media upload failed", 502);
  }
  const ref = getDatabase().collection("mediaAssets").doc(randomUUID().replaceAll("-", ""));
  const record = mediaAssetWriteSchema.parse({ cloudinaryAssetId: uploaded.asset_id, publicId: uploaded.public_id, resourceType: kind.resource, deliveryType: "upload", version: uploaded.version, secureUrl: uploaded.secure_url, format: uploaded.format, width: uploaded.width ?? null, height: uploaded.height ?? null, bytes: uploaded.bytes, originalFilename: file.name.slice(0, 255), altText: "", folder: uploaded.folder ?? "bemotion/media", assetFolder: null, tags: [], uploadStatus: "uploaded", uploadedBy: actorId });
  try {
    await getDatabase().runTransaction(async (transaction) => {
      transaction.create(ref, { ...record, schemaVersion: 1, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), createdBy: actorId, updatedBy: actorId });
      appendAuditLog(transaction, { actorId, actorType: "admin", action: "media.uploaded", resourceType: "mediaAsset", resourceId: ref.id, requestId, changeSummary: { changedFields: ["uploadStatus"] }, metadata: { resourceType: kind.resource } });
    });
  } catch {
    await cloudinary.uploader.destroy(uploaded.public_id, { resource_type: kind.resource }).catch(() => undefined);
    throw new AppError("UPLOAD_FAILED", "Media metadata could not be saved", 503);
  }
  return { id: ref.id, secureUrl: record.secureUrl, originalFilename: record.originalFilename, resourceType: record.resourceType, bytes: record.bytes };
}

export async function updateMedia(actorId: string, id: string, input: unknown, requestId: string) {
  const parsed = mediaUpdateSchema.parse(input);
  const ref = getDatabase().collection("mediaAssets").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Media asset was not found", 404);
    if (snapshot.data()?.deletedAt) throw new AppError("CONFLICT", "Archived media cannot be edited", 409);
    transaction.update(ref, { ...parsed, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId });
    appendAuditLog(transaction, { actorId, actorType: "admin", action: "media.updated", resourceType: "mediaAsset", resourceId: id, requestId, changeSummary: { changedFields: Object.keys(parsed) }, metadata: {} });
  });
  return { id, ...parsed };
}

export async function archiveMedia(actorId: string, id: string, requestId: string) {
  const ref = getDatabase().collection("mediaAssets").doc(id);
  await getDatabase().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new AppError("NOT_FOUND", "Media asset was not found", 404);
    if (snapshot.data()?.deletedAt) return;
    transaction.update(ref, { uploadStatus: "archived", deletedAt: FieldValue.serverTimestamp(), deletedBy: actorId, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId });
    appendAuditLog(transaction, { actorId, actorType: "admin", action: "media.archived", resourceType: "mediaAsset", resourceId: id, requestId, changeSummary: { changedFields: ["uploadStatus"] }, metadata: {} });
  });
}
