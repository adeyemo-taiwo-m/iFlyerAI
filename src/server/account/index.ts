import { createAppError, type AppError } from "@/lib/errors";
import { normalizePhone } from "@/lib/phone";
import { BrandProfileInputSchema, OnboardingInputSchema, type BrandProfileInput, type OnboardingInput } from "@/schemas/account";
import { requireUser, type SessionUser } from "@/server/auth";
import { zeroCreditsForAccountDeletion } from "@/server/credits";
import { type CoreDataStoreState } from "@/server/db/client";
import { getRuntimeRepository } from "@/server/db/runtime";
import { getDefaultStorageServiceState, type StorageServiceState } from "@/server/storage";
import { getSupabaseAdminClient } from "@/server/supabase/admin";
import type { BrandProfileRow, ProfileRow } from "@/types/database";
import { err, ok, type Result } from "@/types/result";

export type AccountServiceOptions = {
  sessionUser?: SessionUser | null;
  state?: CoreDataStoreState;
  storageState?: StorageServiceState;
};

function normalizeBrandInput(input: BrandProfileInput | OnboardingInput): Result<{
  businessName: string;
  tagline: string | null;
  phoneE164: string;
  instagramHandle: string | null;
  address: string | null;
  website: string | null;
  logoAssetId: string | null;
  primaryColor: string | null;
  secondaryColor: string | null;
  fontFamily: "Inter" | "Noto Sans" | "DM Sans" | null;
}, AppError> {
  const parsed = ("businessType" in input ? OnboardingInputSchema : BrandProfileInputSchema).safeParse(input);
  if (!parsed.success) return err(createAppError("VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Check your details and try again."));
  const phone = normalizePhone(parsed.data.phone);
  if (!phone.ok) return phone;
  return ok({
    businessName: parsed.data.businessName,
    tagline: parsed.data.tagline?.trim() || null,
    phoneE164: phone.value.e164,
    instagramHandle: parsed.data.instagramHandle?.trim() || null,
    address: parsed.data.address?.trim() || null,
    website: parsed.data.website?.trim() || null,
    logoAssetId: parsed.data.logoAssetId?.trim() || null,
    primaryColor: parsed.data.primaryColor || null,
    secondaryColor: parsed.data.secondaryColor || null,
    fontFamily: parsed.data.fontFamily ?? "Inter",
  });
}

export async function getAccountData(options: AccountServiceOptions = {}): Promise<Result<{ profile: ProfileRow; brand: BrandProfileRow | null }, AppError>> {
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;
  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id }, options.state);
  const brandRes = await repo.getBrandProfile(authRes.value.user.id);
  return ok({ profile: authRes.value.profile, brand: brandRes.ok ? brandRes.value : null });
}

export async function saveBrandProfile(
  rawInput: unknown,
  options: AccountServiceOptions = {},
): Promise<Result<BrandProfileRow, AppError>> {
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;
  const parsed = BrandProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) return err(createAppError("VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Check your brand details and try again."));
  const normalized = normalizeBrandInput(parsed.data);
  if (!normalized.ok) return normalized;

  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id }, options.state);
  if (normalized.value.logoAssetId) {
    const assetRes = await repo.getAsset(normalized.value.logoAssetId);
    if (!assetRes.ok || assetRes.value.kind !== "logo") return err(createAppError("VALIDATION_FAILED", "Choose a valid uploaded logo."));
  }
  return repo.upsertBrandProfile({
    user_id: authRes.value.user.id,
    business_name: normalized.value.businessName,
    tagline: normalized.value.tagline,
    phone_e164: normalized.value.phoneE164,
    instagram_handle: normalized.value.instagramHandle,
    address: normalized.value.address,
    website: normalized.value.website,
    logo_asset_id: normalized.value.logoAssetId,
    primary_color: normalized.value.primaryColor,
    secondary_color: normalized.value.secondaryColor,
    font_family: normalized.value.fontFamily,
  });
}

export async function saveOnboarding(
  rawInput: unknown,
  options: AccountServiceOptions = {},
): Promise<Result<{ profile: ProfileRow; brand: BrandProfileRow }, AppError>> {
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;
  const parsed = OnboardingInputSchema.safeParse(rawInput);
  if (!parsed.success) return err(createAppError("VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Complete the required details."));
  const normalized = normalizeBrandInput(parsed.data);
  if (!normalized.ok) return normalized;

  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id }, options.state);
  if (normalized.value.logoAssetId) {
    const assetRes = await repo.getAsset(normalized.value.logoAssetId);
    if (!assetRes.ok || assetRes.value.kind !== "logo") return err(createAppError("VALIDATION_FAILED", "Choose a valid uploaded logo."));
  }
  const brandRes = await repo.upsertBrandProfile({
    user_id: authRes.value.user.id,
    business_name: normalized.value.businessName,
    tagline: normalized.value.tagline,
    phone_e164: normalized.value.phoneE164,
    instagram_handle: normalized.value.instagramHandle,
    address: normalized.value.address,
    website: normalized.value.website,
    logo_asset_id: normalized.value.logoAssetId,
    primary_color: normalized.value.primaryColor,
    secondary_color: normalized.value.secondaryColor,
    font_family: normalized.value.fontFamily,
  });
  if (!brandRes.ok) return brandRes;
  const profileRes = await repo.updateProfile(authRes.value.user.id, {
    business_name_default: normalized.value.businessName,
    business_type: parsed.data.businessType,
    onboarding_state: "completed",
  });
  if (!profileRes.ok) return profileRes;
  return ok({ profile: profileRes.value, brand: brandRes.value });
}

export async function skipOnboarding(options: AccountServiceOptions = {}): Promise<Result<ProfileRow, AppError>> {
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;
  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id }, options.state);
  return repo.updateProfile(authRes.value.user.id, { onboarding_state: "skipped" });
}

export async function updateTheme(
  theme: ProfileRow["theme_preference"],
  options: AccountServiceOptions = {},
): Promise<Result<ProfileRow, AppError>> {
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;
  if (theme !== "light" && theme !== "dark" && theme !== "system") return err(createAppError("VALIDATION_FAILED", "Choose Light, Dark, or System."));
  const repo = getRuntimeRepository({ role: "authenticated", userId: authRes.value.user.id }, options.state);
  return repo.updateProfile(authRes.value.user.id, { theme_preference: theme });
}

/**
 * Deletes the user's mutable workspace data and stored media while keeping append-only
 * financial records (`credit_ledger`, `payments`) intact and zeroing remaining credits via adjustment.
 */
export async function deleteAccount(options: AccountServiceOptions = {}): Promise<Result<true, AppError>> {
  const authRes = await requireUser({ sessionUser: options.sessionUser, state: options.state });
  if (!authRes.ok) return authRes;
  const userId = authRes.value.user.id;
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, options.state);

  const cleaned = await serviceRepo.deleteUserWorkspaceData(userId);
  if (!cleaned.ok) return cleaned;

  if (!options.state && process.env.NODE_ENV !== "test") {
    const storage = getSupabaseAdminClient().storage;
    const uploadsPaths = cleaned.value.deletedAssets
      .filter((asset) => asset.bucket === "uploads")
      .map((asset) => asset.bucket_path);
    const rendersPaths = cleaned.value.deletedAssets
      .filter((asset) => asset.bucket === "renders")
      .map((asset) => asset.bucket_path);
    if (uploadsPaths.length > 0) await storage.from("uploads").remove(uploadsPaths);
    if (rendersPaths.length > 0) await storage.from("renders").remove(rendersPaths);
  } else {
    const storageState = options.storageState ?? getDefaultStorageServiceState();
    for (const asset of cleaned.value.deletedAssets) {
      storageState.storedObjects.delete(asset.bucket_path);
    }
  }

  const zeroRes = await zeroCreditsForAccountDeletion(userId, {
    state: options.state,
    actor: { role: "service_role" },
  });
  if (!zeroRes.ok) return zeroRes;

  return ok(true);
}
