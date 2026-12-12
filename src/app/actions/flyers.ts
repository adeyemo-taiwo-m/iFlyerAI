"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { createAppError, type AppError } from "@/lib/errors";
import {
  requestEmailMagicLink,
  requireUser,
  signInWithPassword,
  signUpWithPassword,
} from "@/server/auth";
import {
  confirmUpload,
  createSignedDownloadUrl,
  requestUploadUrl,
} from "@/server/storage";
import {
  confirmSupabaseUpload,
  createSupabaseSignedDownloadUrl,
  requestSupabaseUploadUrl,
} from "@/server/storage/supabase";
import {
  createDraftFromTemplate,
  deleteFlyer,
  duplicateFlyer,
  exportFlyer,
  getFlyerDownloadLink,
  listUserFlyers,
  renameFlyer,
  requestPreviewRender,
  saveDraft,
  type ExportFlyerResult,
  type ExportOptions,
  type FlyerDownloadLink,
  type PreviewRenderResult,
} from "@/server/flyers";
import { getRuntimeRepository } from "@/server/db/runtime";
import { getSupabaseServerClient } from "@/server/supabase/server";
import type { AssetRow, FlyerRow } from "@/types/database";
import type { FlyerListItem } from "@/server/flyers";
import type { RenderIssue } from "@/types/render";
import { err, ok, type Result } from "@/types/result";

const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  redirectTo: z.string().optional(),
});

const passwordAuthSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  redirectTo: z.string().optional(),
});

function sanitizeRedirectTarget(redirectTo?: string): string {
  return redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
    ? redirectTo
    : "/app";
}

async function getRequestClientIp(): Promise<string> {
  const headerStore = await headers();
  return (
    headerStore.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    headerStore.get("x-real-ip") ||
    "unknown"
  );
}

/**
 * Signs in with email + password via Supabase Auth and establishes session cookies.
 */
export async function signInWithPasswordAction(rawInput: {
  email: string;
  password: string;
  redirectTo?: string;
}): Promise<Result<{ redirectTo: string }, AppError>> {
  const parsed = passwordAuthSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Check your email and password and try again.",
      ),
    );
  }

  try {
    const ip = await getRequestClientIp();
    const res = await signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
      ip,
    });
    if (!res.ok) return res;

    return ok({
      redirectTo: sanitizeRedirectTarget(parsed.data.redirectTo),
    });
  } catch (error) {
    console.error("[auth] signInWithPasswordAction failed", error);
    return err(createAppError("INTERNAL"));
  }
}

/**
 * Registers a new user with email + password via Supabase Auth.
 */
export async function signUpWithPasswordAction(rawInput: {
  email: string;
  password: string;
  redirectTo?: string;
}): Promise<
  Result<
    {
      signedIn: boolean;
      requiresEmailConfirmation: boolean;
      redirectTo: string;
      message: string;
    },
    AppError
  >
> {
  const parsed = passwordAuthSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Check your email and password and try again.",
      ),
    );
  }

  try {
    const ip = await getRequestClientIp();
    const safeRedirect = sanitizeRedirectTarget(parsed.data.redirectTo);
    const res = await signUpWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
      ip,
      redirectTo: safeRedirect,
    });
    if (!res.ok) return res;

    return ok({
      signedIn: res.value.signedIn,
      requiresEmailConfirmation: res.value.requiresEmailConfirmation,
      redirectTo: safeRedirect,
      message: res.value.message,
    });
  } catch (error) {
    console.error("[auth] signUpWithPasswordAction failed", error);
    return err(createAppError("INTERNAL"));
  }
}

/**
 * Sends a real Supabase Auth magic link. The session is established only after
 * the callback exchanges the one-time code for a verified session.
 */
export async function signInAction(rawInput: {
  email: string;
  redirectTo?: string;
}): Promise<Result<{ redirectTo: string; message: string }, AppError>> {
  const parsed = signInSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Enter a valid email address.",
      ),
    );
  }

  const ip = await getRequestClientIp();
  const safeRedirect = sanitizeRedirectTarget(parsed.data.redirectTo);
  const magicRes = await requestEmailMagicLink({
    email: parsed.data.email,
    ip,
    redirectTo: safeRedirect,
  });
  if (!magicRes.ok) return magicRes;

  return ok({
    redirectTo: `/auth?sent=1&next=${encodeURIComponent(safeRedirect)}`,
    message: magicRes.value.message,
  });
}

export async function signOutAction(): Promise<void> {
  const supabase = await getSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/auth");
}

/**
 * Creates a draft flyer from a template and returns the draft ID so the client or form can redirect to `/app/create/[draftId]`.
 */
export async function useDesignAction(input: {
  templateId: string;
  format?: "status" | "ig_post" | "story" | "fb_post" | "a4";
  themeId?: string;
  applyBrandKit?: boolean;
  description?: string;
  title?: string;
  productImageAssetIds?: string[];
  generateInitialPreview?: boolean;
}): Promise<Result<{ draftId: string }, AppError>> {
  const { generateInitialPreview, ...draftInput } = input;
  const draftRes = await createDraftFromTemplate(draftInput);
  if (!draftRes.ok) return draftRes;

  if (generateInitialPreview) {
    await requestPreviewRender(draftRes.value.id, draftRes.value.content);
  }

  return ok({ draftId: draftRes.value.id });
}

/**
 * Debounced draft auto-save server action (`saveDraft`).
 */
export async function saveDraftAction(
  flyerId: string,
  content: unknown,
): Promise<Result<FlyerRow, AppError>> {
  return saveDraft(flyerId, content);
}

/**
 * Renames a flyer's display title.
 */
export async function renameFlyerAction(
  flyerId: string,
  title: string,
): Promise<Result<FlyerRow, AppError>> {
  return renameFlyer(flyerId, title);
}

/**
 * Requests a preview render (`purpose: 'preview'`) for the flyer editor.
 */
export async function generateFlyerPreviewAction(
  flyerId: string,
  content: unknown,
  correlationId?: string,
  options?: { refinementPrompt?: string },
): Promise<
  Result<
    PreviewRenderResult,
    AppError & { warnings?: RenderIssue[]; issues?: RenderIssue[] }
  >
> {
  return requestPreviewRender(flyerId, content, {
    correlationId,
    refinementPrompt: options?.refinementPrompt,
  });
}

/**
 * Exports a flyer (`exportFlyer(flyerId, version)`).
 */
export async function exportFlyerAction(
  flyerId: string,
  exportOptions: ExportOptions | number = {},
  correlationId?: string,
): Promise<Result<ExportFlyerResult, AppError & { issues?: RenderIssue[] }>> {
  return exportFlyer(flyerId, exportOptions, { correlationId });
}

export async function duplicateFlyerAction(flyerId: string): Promise<Result<{ draftId: string }, AppError>> {
  const duplicated = await duplicateFlyer(flyerId);
  if (!duplicated.ok) return duplicated;
  return ok({ draftId: duplicated.value.id });
}

export async function deleteFlyerAction(flyerId: string): Promise<Result<true, AppError>> {
  return deleteFlyer(flyerId);
}

export async function listUserFlyersAction(): Promise<Result<FlyerListItem[], AppError>> {
  return listUserFlyers();
}

export async function toggleFlyerFavoriteAction(
  flyerId: string,
  favorite: boolean,
): Promise<Result<boolean, AppError>> {
  const authRes = await requireUser();
  if (!authRes.ok) return authRes;
  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id });
  return repo.setFlyerFavorite(flyerId, favorite);
}

export async function getFlyerDownloadUrlAction(
  flyerId: string,
): Promise<Result<FlyerDownloadLink, AppError>> {
  return getFlyerDownloadLink(flyerId);
}

/**
 * Requests a short-lived signed upload URL for a logo or product image.
 */
export async function requestAssetUploadAction(input: {
  kind: "logo" | "product_image";
  fileName: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml";
  sizeBytes: number;
}): Promise<
  Result<{ uploadId: string; uploadUrl: string; expiresAtMs: number }, AppError>
> {
  const authRes = await requireUser();
  if (!authRes.ok) return authRes;

  const sessionRes = process.env.NODE_ENV === "test"
    ? requestUploadUrl(authRes.value.user.id, input)
    : await requestSupabaseUploadUrl(authRes.value.user.id, input);
  if (!sessionRes.ok) return sessionRes;

  return ok({
    uploadId: sessionRes.value.uploadId,
    uploadUrl: sessionRes.value.uploadUrl,
    expiresAtMs: sessionRes.value.expiresAtMs,
  });
}

/**
 * Confirms an uploaded asset after bytes are sent, validates magic bytes and dimensions,
 * and returns the asset row plus a signed preview URL.
 */
export async function confirmAssetUploadAction(uploadId: string): Promise<
  Result<
    {
      asset: AssetRow;
      signedUrl: string;
    },
    AppError
  >
> {
  const authRes = await requireUser();
  if (!authRes.ok) return authRes;

  const confirmedRes = process.env.NODE_ENV === "test"
    ? await confirmUpload(authRes.value.user.id, uploadId)
    : await confirmSupabaseUpload(authRes.value.user.id, uploadId);
  if (!confirmedRes.ok) return confirmedRes;

  const signedRes = process.env.NODE_ENV === "test"
    ? createSignedDownloadUrl(authRes.value.user.id, confirmedRes.value.id)
    : await createSupabaseSignedDownloadUrl(authRes.value.user.id, confirmedRes.value.id);
  if (!signedRes.ok) return signedRes;

  return ok({
    asset: confirmedRes.value,
    signedUrl: signedRes.value.url,
  });
}
