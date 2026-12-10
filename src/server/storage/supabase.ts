import { randomUUID } from "node:crypto";

import { createAppError, type AppError } from "@/lib/errors";
import { UploadUrlRequestSchema } from "@/schemas/upload";
import { getRuntimeRepository } from "@/server/db/runtime";
import { getSupabaseAdminClient } from "@/server/supabase/admin";
import { validateUploadedBytes } from "@/server/storage/validate-file";
import type { AssetRow, StorageBucketName } from "@/types/database";
import type { PendingUploadSession } from "@/server/storage";
import { err, ok, type Result } from "@/types/result";

const EXTENSION_BY_MIME = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
} as const;

type UploadSessionRow = {
  id: string;
  user_id: string;
  kind: "logo" | "product_image";
  file_name: string;
  declared_mime_type: keyof typeof EXTENSION_BY_MIME;
  declared_size_bytes: number;
  bucket_path: string;
  expires_at: string;
  confirmed_at: string | null;
};

function storageError(): AppError {
  return createAppError("INTERNAL", "The file could not be stored. Try again.");
}

function notFound(): AppError {
  return createAppError("NOT_FOUND", "Upload session was not found.");
}

async function getUploadSession(userId: string, uploadId: string): Promise<Result<UploadSessionRow, AppError>> {
  const { data, error } = await getSupabaseAdminClient()
    .from("storage_upload_sessions")
    .select("*")
    .eq("id", uploadId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return err(storageError());
  if (!data) return err(notFound());
  return ok(data as UploadSessionRow);
}

export async function requestSupabaseUploadUrl(
  userId: string,
  rawInput: unknown,
): Promise<Result<PendingUploadSession, AppError>> {
  if (!userId.trim()) return err(createAppError("UNAUTHENTICATED"));
  const parsed = UploadUrlRequestSchema.safeParse(rawInput);
  if (!parsed.success) return err(createAppError("UPLOAD_INVALID", parsed.error.issues[0]?.message ?? "This file cannot be used."));

  const uploadId = randomUUID();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  const ext = EXTENSION_BY_MIME[parsed.data.mimeType];
  const bucketPath = `${userId}/${parsed.data.kind}/${uploadId}.${ext}`;
  const { error } = await getSupabaseAdminClient().from("storage_upload_sessions").insert({
    id: uploadId,
    user_id: userId,
    kind: parsed.data.kind,
    file_name: parsed.data.fileName,
    declared_mime_type: parsed.data.mimeType,
    declared_size_bytes: parsed.data.sizeBytes,
    bucket_path: bucketPath,
    expires_at: expiresAt.toISOString(),
  });
  if (error) return err(storageError());

  return ok({
    uploadId,
    userId,
    kind: parsed.data.kind,
    fileName: parsed.data.fileName,
    declaredMimeType: parsed.data.mimeType,
    declaredSizeBytes: parsed.data.sizeBytes,
    bucket: "uploads",
    bucketPath,
    uploadUrl: `/api/storage/upload/${uploadId}`,
    expiresAtMs: expiresAt.getTime(),
    attemptCount: 0,
  });
}

export async function uploadSupabaseBytesToSession(
  userId: string,
  uploadId: string,
  bytes: Buffer,
): Promise<Result<{ uploadId: string; receivedBytes: number }, AppError>> {
  const sessionRes = await getUploadSession(userId, uploadId);
  if (!sessionRes.ok) return sessionRes;
  const session = sessionRes.value;
  if (Date.now() > new Date(session.expires_at).getTime()) return err(createAppError("UPLOAD_INVALID", "Upload link expired. Request a new upload link."));
  if (bytes.length > session.declared_size_bytes) return err(createAppError("UPLOAD_INVALID", "The file is larger than the allowed size."));

  const { error } = await getSupabaseAdminClient().storage.from("uploads").upload(session.bucket_path, bytes, {
    contentType: session.declared_mime_type,
    upsert: true,
  });
  if (error) return err(storageError());
  return ok({ uploadId, receivedBytes: bytes.length });
}

export async function confirmSupabaseUpload(userId: string, uploadId: string): Promise<Result<AssetRow, AppError>> {
  const sessionRes = await getUploadSession(userId, uploadId);
  if (!sessionRes.ok) return sessionRes;
  const session = sessionRes.value;
  if (session.confirmed_at) return err(createAppError("VALIDATION_FAILED", "This upload was already confirmed."));
  if (Date.now() > new Date(session.expires_at).getTime()) return err(createAppError("UPLOAD_INVALID", "Upload link expired. Request a new upload link."));

  const storage = getSupabaseAdminClient().storage.from("uploads");
  const downloaded = await storage.download(session.bucket_path);
  if (downloaded.error || !downloaded.data) return err(createAppError("UPLOAD_INVALID", "Upload was interrupted before completion. Retry uploading the file."));
  const bytes = Buffer.from(await downloaded.data.arrayBuffer());
  const validated = await validateUploadedBytes({
    kind: session.kind,
    declaredMimeType: session.declared_mime_type,
    fileName: session.file_name,
    bytes,
  });
  if (!validated.ok) return validated;

  const sanitizedUpload = await storage.upload(session.bucket_path, validated.value.sanitizedBytes, {
    contentType: validated.value.mimeType,
    upsert: true,
  });
  if (sanitizedUpload.error) return err(storageError());

  const repo = getRuntimeRepository({ role: "service_role" });
  const assetRes = await repo.insertAsset({
    user_id: userId,
    kind: session.kind,
    bucket: "uploads",
    bucket_path: session.bucket_path,
    hash: validated.value.hash,
    width: validated.value.width,
    height: validated.value.height,
    mime_type: validated.value.mimeType,
    size_bytes: validated.value.sizeBytes,
  });
  if (!assetRes.ok) return assetRes;

  await getSupabaseAdminClient().from("storage_upload_sessions").update({ confirmed_at: new Date().toISOString() }).eq("id", uploadId);
  return assetRes;
}

export async function createSupabaseSignedDownloadUrl(
  userId: string,
  assetId: string,
  expiresInSeconds = 300,
): Promise<Result<{ url: string; expiresAtMs: number }, AppError>> {
  const repo = getRuntimeRepository({ role: "authenticated", userId });
  const assetRes = await repo.getAsset(assetId);
  if (!assetRes.ok) return assetRes;
  const asset = assetRes.value;
  if (asset.deleted_at) return err(createAppError("NOT_FOUND", "This file has been deleted."));
  const expires = Math.min(Math.max(expiresInSeconds, 30), 3600);
  const { data, error } = await getSupabaseAdminClient().storage.from(asset.bucket).createSignedUrl(asset.bucket_path, expires);
  if (error || !data?.signedUrl) return err(storageError());
  return ok({ url: data.signedUrl, expiresAtMs: Date.now() + expires * 1000 });
}

export async function storeSupabaseRenderedAsset(input: {
  userId: string;
  kind: "preview" | "export";
  mimeType: "image/png" | "image/jpeg";
  bytes: Buffer;
  width: number;
  height: number;
  hash: string;
  correlationId?: string;
}): Promise<Result<AssetRow, AppError>> {
  const assetId = randomUUID();
  const ext = input.mimeType === "image/jpeg" ? "jpg" : "png";
  const correlationSegment = input.correlationId?.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || "asset";
  const bucketPath = `${input.userId}/${input.kind}/${correlationSegment}/${assetId}.${ext}`;
  const { error } = await getSupabaseAdminClient().storage.from("renders").upload(bucketPath, input.bytes, {
    contentType: input.mimeType,
    upsert: false,
  });
  if (error) return err(storageError());

  const repo = getRuntimeRepository({ role: "service_role" });
  const assetRes = await repo.insertAsset({
    id: assetId,
    user_id: input.userId,
    kind: input.kind,
    bucket: "renders" as StorageBucketName,
    bucket_path: bucketPath,
    hash: input.hash,
    width: input.width,
    height: input.height,
    mime_type: input.mimeType,
    size_bytes: input.bytes.length,
  });
  if (!assetRes.ok) await getSupabaseAdminClient().storage.from("renders").remove([bucketPath]);
  return assetRes;
}
