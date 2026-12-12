import { randomUUID } from "node:crypto";

import { createAppError, type AppError } from "@/lib/errors";
import { getSupabaseAdminClient } from "@/server/supabase/admin";
import type { DbActor } from "@/server/db/client";
import type {
  AiRequestRow,
  AnalyticsEventRow,
  AssetRow,
  AuditLogRow,
  BrandProfileRow,
  FlyerRow,
  FlyerVersionRow,
  PaymentRow,
  ProfileRow,
  RenderJobRow,
  SubscriptionRow,
  TemplateRow,
  WebhookEventRow,
} from "@/types/database";
import { err, ok, type Result } from "@/types/result";

type EqQuery = { eq(column: string, value: string): unknown };
type DatabaseError = { code?: string; message?: string } | null;

function databaseError(error: DatabaseError, notFoundMessage = "We could not find that item."): AppError {
  if (!error) return createAppError("INTERNAL");
  if (error.code === "PGRST116") return createAppError("NOT_FOUND", notFoundMessage);
  if (error.code === "42501") return createAppError("FORBIDDEN");
  if (error.code === "23505") return createAppError("VALIDATION_FAILED", "That record already exists.");
  if (error.code === "23503" || error.code === "23514") return createAppError("VALIDATION_FAILED", "That record could not be saved.");
  return createAppError("INTERNAL");
}

function resultFrom<T>(data: T | null, error: DatabaseError, notFoundMessage = "We could not find that item."): Result<T, AppError> {
  if (error) return err(databaseError(error, notFoundMessage));
  if (data === null) return err(createAppError("NOT_FOUND", notFoundMessage));
  return ok(data);
}

function serviceOnly(actor: DbActor): Result<true, AppError> {
  return actor.role === "service_role" ? ok(true) : err(createAppError("FORBIDDEN", "Only the server can perform this action."));
}

function ownerAllowed(actor: DbActor, userId: string): Result<true, AppError> {
  if (actor.role === "service_role") return ok(true);
  if (actor.role === "authenticated" && actor.userId === userId) return ok(true);
  return err(createAppError("FORBIDDEN"));
}

function rows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

/** Durable runtime repository. Tests continue using the synchronous in-memory repository. */
export class SupabaseRepository {
  private readonly client = getSupabaseAdminClient();

  constructor(private readonly actor: DbActor) {}

  private ownerQuery<T>(query: T, userId: string, column = "user_id"): T {
    const filtered = (query as EqQuery).eq(column, this.actor.role === "authenticated" ? this.actor.userId : userId);
    return filtered as T;
  }

  async getProfile(userId: string): Promise<Result<ProfileRow, AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("profiles").select("*").eq("id", userId).maybeSingle();
    return resultFrom(data as ProfileRow | null, error, "We could not find your profile.");
  }

  /** Counts registered user profiles (service-role only, used by the admin dashboard). */
  async countProfiles(): Promise<Result<number, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { count, error } = await this.client.from("profiles").select("id", { count: "exact", head: true });
    return error ? err(databaseError(error)) : ok(count ?? 0);
  }

  async insertProfile(input: Pick<ProfileRow, "id"> & Partial<Omit<ProfileRow, "id" | "created_at" | "updated_at">>): Promise<Result<ProfileRow, AppError>> {
    const allowed = ownerAllowed(this.actor, input.id);
    if (!allowed.ok) return allowed;
    const isService = this.actor.role === "service_role";
    const { data, error } = await this.client.from("profiles").insert({
      id: input.id,
      business_name_default: input.business_name_default ?? null,
      business_type: input.business_type ?? null,
      onboarding_state: input.onboarding_state ?? "not_started",
      theme_preference: input.theme_preference ?? "system",
      is_admin: isService ? Boolean(input.is_admin) : false,
      starter_credits_granted: isService ? Boolean(input.starter_credits_granted) : false,
    }).select("*").single();
    return resultFrom(data as ProfileRow | null, error, "We could not create your profile.");
  }

  async updateProfile(userId: string, patch: Partial<Omit<ProfileRow, "id" | "created_at" | "updated_at">>): Promise<Result<ProfileRow, AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    const safePatch = { ...patch } as Record<string, unknown>;
    if (this.actor.role !== "service_role") {
      delete safePatch.is_admin;
      delete safePatch.starter_credits_granted;
    }
    const { data, error } = await this.ownerQuery(this.client.from("profiles").update(safePatch), userId).eq("id", userId).select("*").single();
    return resultFrom(data as ProfileRow | null, error, "We could not update your profile.");
  }

  async listFlyers(userId: string, options?: { includeDeleted?: boolean }): Promise<Result<FlyerRow[], AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    let query = this.ownerQuery(this.client.from("flyers").select("*").order("updated_at", { ascending: false }), userId);
    if (!options?.includeDeleted) query = query.is("deleted_at", null);
    const { data, error } = await query;
    return error ? err(databaseError(error)) : ok(rows<FlyerRow>(data));
  }

  async listAssets(userId: string, options?: { kind?: AssetRow["kind"] }): Promise<Result<AssetRow[], AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    let query = this.ownerQuery(this.client.from("assets").select("*").is("deleted_at", null).order("created_at", { ascending: false }), userId);
    if (options?.kind) query = query.eq("kind", options.kind);
    const { data, error } = await query;
    return error ? err(databaseError(error)) : ok(rows<AssetRow>(data));
  }

  async listTemplates(options?: { category?: string; includeUnpublished?: boolean }): Promise<Result<TemplateRow[], AppError>> {
    let query = this.client.from("templates").select("*");
    if (!options?.includeUnpublished || this.actor.role !== "service_role") query = query.eq("status", "published");
    if (options?.category) query = query.eq("category", options.category);
    const { data, error } = await query.order("version", { ascending: false });
    if (error) return err(databaseError(error));
    const latest = new Map<string, TemplateRow>();
    for (const row of rows<TemplateRow>(data)) if (!latest.has(row.id)) latest.set(row.id, row);
    return ok([...latest.values()]);
  }

  async upsertTemplate(input: Omit<TemplateRow, "created_at" | "updated_at">): Promise<Result<TemplateRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const existingRes = await this.client.from("templates").select("*").eq("id", input.id).eq("version", input.version).maybeSingle();
    if (existingRes.error) return err(databaseError(existingRes.error));
    const existing = existingRes.data as TemplateRow | null;
    if (existing?.status === "published" && existing.definition_hash !== input.definition_hash) {
      return err(createAppError("VALIDATION_FAILED", `Published template ${input.id}@${input.version} is immutable and cannot be changed in place.`));
    }
    const { data, error } = await this.client.from("templates").upsert({ ...input, created_at: existing?.created_at, updated_at: new Date().toISOString() }, { onConflict: "id,version" }).select("*").single();
    return resultFrom(data as TemplateRow | null, error, "We could not save that template.");
  }

  async updateTemplateStatus(templateId: string, version: number, status: TemplateRow["status"]): Promise<Result<TemplateRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("templates").update({ status }).eq("id", templateId).eq("version", version).select("*").single();
    return resultFrom(data as TemplateRow | null, error, "We could not find that template.");
  }

  async insertAsset(input: Omit<AssetRow, "id" | "created_at" | "deleted_at"> & { id?: string }): Promise<Result<AssetRow, AppError>> {
    const allowed = ownerAllowed(this.actor, input.user_id);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("assets").insert({ ...input, id: input.id ?? randomUUID(), deleted_at: null }).select("*").single();
    return resultFrom(data as AssetRow | null, error, "We could not save that asset.");
  }

  async getAsset(assetId: string): Promise<Result<AssetRow, AppError>> {
    let query = this.client.from("assets").select("*").eq("id", assetId);
    if (this.actor.role === "authenticated") query = query.eq("user_id", this.actor.userId);
    const { data, error } = await query.maybeSingle();
    return resultFrom(data as AssetRow | null, error);
  }

  async deleteAsset(assetId: string): Promise<Result<AssetRow, AppError>> {
    const existing = await this.getAsset(assetId);
    if (!existing.ok) return existing;
    const { data, error } = await this.client.from("assets").delete().eq("id", assetId).select("*").single();
    return resultFrom(data as AssetRow | null, error);
  }

  async upsertBrandProfile(input: Omit<BrandProfileRow, "id" | "created_at" | "updated_at">): Promise<Result<BrandProfileRow, AppError>> {
    const allowed = ownerAllowed(this.actor, input.user_id);
    if (!allowed.ok) return allowed;
    if (!/^\+[1-9][0-9]{6,14}$/.test(input.phone_e164)) return err(createAppError("VALIDATION_FAILED", "Phone number must be stored in E.164 format."));
    const { data, error } = await this.client.from("brand_profiles").upsert(input, { onConflict: "user_id" }).select("*").single();
    return resultFrom(data as BrandProfileRow | null, error, "We could not save your brand profile.");
  }

  async getBrandProfile(userId: string): Promise<Result<BrandProfileRow, AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.ownerQuery(this.client.from("brand_profiles").select("*"), userId).maybeSingle();
    return resultFrom(data as BrandProfileRow | null, error);
  }

  async insertFlyer(input: Omit<FlyerRow, "id" | "created_at" | "updated_at" | "deleted_at"> & { id?: string }): Promise<Result<FlyerRow, AppError>> {
    const allowed = ownerAllowed(this.actor, input.user_id);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("flyers").insert({ ...input, id: input.id ?? randomUUID(), deleted_at: null }).select("*").single();
    return resultFrom(data as FlyerRow | null, error, "We could not create that flyer.");
  }

  async getFlyer(flyerId: string): Promise<Result<FlyerRow, AppError>> {
    let query = this.client.from("flyers").select("*").eq("id", flyerId);
    if (this.actor.role === "authenticated") query = query.eq("user_id", this.actor.userId);
    const { data, error } = await query.maybeSingle();
    return resultFrom(data as FlyerRow | null, error);
  }

  async updateFlyer(flyerId: string, patch: Partial<Pick<FlyerRow, "title" | "format" | "theme_id" | "content" | "status" | "preview_asset_id" | "deleted_at">>): Promise<Result<FlyerRow, AppError>> {
    const existing = await this.getFlyer(flyerId);
    if (!existing.ok) return existing;
    const { data, error } = await this.client.from("flyers").update(patch).eq("id", flyerId).select("*").single();
    return resultFrom(data as FlyerRow | null, error);
  }

  async deleteFlyer(flyerId: string): Promise<Result<FlyerRow, AppError>> {
    const existing = await this.getFlyer(flyerId);
    if (!existing.ok) return existing;
    const { data, error } = await this.client.from("flyers").delete().eq("id", flyerId).select("*").single();
    if (error) return err(databaseError(error));
    await this.client.from("favorite_flyers").delete().eq("flyer_id", flyerId);
    return resultFrom(data as FlyerRow | null, error);
  }

  async setFlyerFavorite(flyerId: string, favorite: boolean): Promise<Result<boolean, AppError>> {
    const flyer = await this.getFlyer(flyerId);
    if (!flyer.ok) return flyer;
    if (favorite) {
      const { error } = await this.client.from("favorite_flyers").upsert({ user_id: flyer.value.user_id, flyer_id: flyerId }, { onConflict: "user_id,flyer_id" });
      return error ? err(databaseError(error)) : ok(true);
    }
    const { error } = await this.client.from("favorite_flyers").delete().eq("user_id", flyer.value.user_id).eq("flyer_id", flyerId);
    return error ? err(databaseError(error)) : ok(false);
  }

  async isFlyerFavorite(flyerId: string): Promise<Result<boolean, AppError>> {
    const flyer = await this.getFlyer(flyerId);
    if (!flyer.ok) return flyer;
    const { data, error } = await this.client.from("favorite_flyers").select("flyer_id").eq("user_id", flyer.value.user_id).eq("flyer_id", flyerId).maybeSingle();
    return error ? err(databaseError(error)) : ok(Boolean(data));
  }

  async insertFlyerVersion(input: Omit<FlyerVersionRow, "id" | "created_at"> & { id?: string }): Promise<Result<FlyerVersionRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("flyer_versions").insert({ ...input, id: input.id ?? randomUUID(), preview_asset_id: input.preview_asset_id ?? null }).select("*").single();
    return resultFrom(data as FlyerVersionRow | null, error, "We could not save that flyer version.");
  }

  async getFlyerVersion(versionId: string): Promise<Result<FlyerVersionRow, AppError>> {
    let query = this.client.from("flyer_versions").select("*").eq("id", versionId);
    if (this.actor.role === "authenticated") query = query.eq("user_id", this.actor.userId);
    const { data, error } = await query.maybeSingle();
    return resultFrom(data as FlyerVersionRow | null, error);
  }

  async listFlyerVersions(flyerId: string): Promise<Result<FlyerVersionRow[], AppError>> {
    const flyer = await this.getFlyer(flyerId);
    if (!flyer.ok) return flyer;
    const { data, error } = await this.client.from("flyer_versions").select("*").eq("flyer_id", flyerId).order("version_number", { ascending: true });
    return error ? err(databaseError(error)) : ok(rows<FlyerVersionRow>(data));
  }

  async attachFlyerVersionExportAsset(versionId: string, exportAssetId: string): Promise<Result<FlyerVersionRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("flyer_versions").update({ export_asset_id: exportAssetId }).eq("id", versionId).select("*").single();
    return resultFrom(data as FlyerVersionRow | null, error);
  }

  async insertAiRequest(input: Omit<AiRequestRow, "id" | "created_at"> & { id?: string }): Promise<Result<AiRequestRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("ai_requests").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as AiRequestRow | null, error);
  }

  async listAiRequests(userId: string, options?: { kind?: AiRequestRow["kind"]; since?: string }): Promise<Result<AiRequestRow[], AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    let query = this.ownerQuery(this.client.from("ai_requests").select("*").order("created_at", { ascending: false }), userId);
    if (options?.kind) query = query.eq("kind", options.kind);
    if (options?.since) query = query.gte("created_at", options.since);
    const { data, error } = await query;
    return error ? err(databaseError(error)) : ok(rows<AiRequestRow>(data));
  }

  /** Lists recent AI requests newest-first (service-role only, capped at 2000 rows). */
  async listAllAiRequests(): Promise<Result<AiRequestRow[], AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("ai_requests").select("*").order("created_at", { ascending: false }).limit(2000);
    return error ? err(databaseError(error)) : ok(rows<AiRequestRow>(data));
  }

  async insertAnalyticsEvent(input: Omit<AnalyticsEventRow, "id" | "created_at"> & { id?: string }): Promise<Result<AnalyticsEventRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("analytics_events").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as AnalyticsEventRow | null, error);
  }

  async listAnalyticsEvents(userId: string): Promise<Result<AnalyticsEventRow[], AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.ownerQuery(this.client.from("analytics_events").select("*").order("created_at", { ascending: false }), userId);
    return error ? err(databaseError(error)) : ok(rows<AnalyticsEventRow>(data));
  }

  /** Lists recent analytics events newest-first (service-role only, capped at 5000 rows). */
  async listAllAnalyticsEvents(): Promise<Result<AnalyticsEventRow[], AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("analytics_events").select("*").order("created_at", { ascending: false }).limit(5000);
    return error ? err(databaseError(error)) : ok(rows<AnalyticsEventRow>(data));
  }

  async insertAuditLog(input: Omit<AuditLogRow, "id" | "created_at"> & { id?: string }): Promise<Result<AuditLogRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("audit_logs").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as AuditLogRow | null, error);
  }

  async listAuditLogs(): Promise<Result<AuditLogRow[], AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("audit_logs").select("*").order("created_at", { ascending: false });
    return error ? err(databaseError(error)) : ok(rows<AuditLogRow>(data));
  }

  async insertRenderJob(input: Omit<RenderJobRow, "id" | "created_at"> & { id?: string }): Promise<Result<RenderJobRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const existing = await this.client.from("render_jobs").select("*").eq("job_id", input.job_id).maybeSingle();
    if (existing.error) return err(databaseError(existing.error));
    if (existing.data) return ok(existing.data as RenderJobRow);
    const { data, error } = await this.client.from("render_jobs").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as RenderJobRow | null, error);
  }

  async listRenderJobs(userId?: string): Promise<Result<RenderJobRow[], AppError>> {
    if (this.actor.role === "anon") return err(createAppError("FORBIDDEN"));
    if (this.actor.role === "authenticated" && (!userId || this.actor.userId !== userId)) return err(createAppError("FORBIDDEN"));
    let query = this.client.from("render_jobs").select("*").order("created_at", { ascending: false });
    if (userId) query = query.eq("user_id", userId);
    const { data, error } = await query;
    return error ? err(databaseError(error)) : ok(rows<RenderJobRow>(data));
  }

  async insertPayment(input: Omit<PaymentRow, "id" | "created_at" | "updated_at"> & { id?: string }): Promise<Result<PaymentRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("payments").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as PaymentRow | null, error);
  }

  async getPayment(paymentId: string): Promise<Result<PaymentRow, AppError>> {
    let query = this.client.from("payments").select("*").eq("id", paymentId);
    if (this.actor.role === "authenticated") query = query.eq("user_id", this.actor.userId);
    const { data, error } = await query.maybeSingle();
    return resultFrom(data as PaymentRow | null, error, "We could not find that payment.");
  }

  async getPaymentByReference(providerReference: string): Promise<Result<PaymentRow, AppError>> {
    let query = this.client.from("payments").select("*").eq("provider_reference", providerReference);
    if (this.actor.role === "authenticated") query = query.eq("user_id", this.actor.userId);
    const { data, error } = await query.maybeSingle();
    return resultFrom(data as PaymentRow | null, error, "We could not find that payment.");
  }

  async listPayments(userId: string): Promise<Result<PaymentRow[], AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.ownerQuery(this.client.from("payments").select("*").order("created_at", { ascending: false }), userId);
    return error ? err(databaseError(error)) : ok(rows<PaymentRow>(data));
  }

  async updatePayment(paymentId: string, patch: Partial<Pick<PaymentRow, "status" | "checkout_url" | "failure_reason" | "provider_payload" | "paid_at">>): Promise<Result<PaymentRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("payments").update(patch).eq("id", paymentId).select("*").single();
    return resultFrom(data as PaymentRow | null, error, "We could not find that payment.");
  }

  async insertSubscription(input: Omit<SubscriptionRow, "id" | "created_at" | "updated_at"> & { id?: string }): Promise<Result<SubscriptionRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const existing = await this.client.from("subscriptions").select("*").eq("user_id", input.user_id).eq("plan_id", input.plan_id).neq("status", "cancelled").limit(1).maybeSingle();
    if (existing.error) return err(databaseError(existing.error));
    if (existing.data) return ok(existing.data as SubscriptionRow);
    const { data, error } = await this.client.from("subscriptions").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as SubscriptionRow | null, error);
  }

  async getSubscription(userId: string): Promise<Result<SubscriptionRow | null, AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.ownerQuery(this.client.from("subscriptions").select("*").order("updated_at", { ascending: false }).limit(1), userId).maybeSingle();
    if (error && error.code !== "PGRST116") return err(databaseError(error));
    return ok((data as SubscriptionRow | null) ?? null);
  }

  /** Looks up a subscription by Paystack subscription code for webhook lifecycle updates. */
  async getSubscriptionByProviderReference(providerReference: string): Promise<Result<SubscriptionRow | null, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("subscriptions").select("*").eq("provider_reference", providerReference).maybeSingle();
    if (error && error.code !== "PGRST116") return err(databaseError(error));
    return ok((data as SubscriptionRow | null) ?? null);
  }

  async updateSubscription(subscriptionId: string, patch: Partial<Omit<SubscriptionRow, "id" | "user_id" | "created_at" | "updated_at">>): Promise<Result<SubscriptionRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("subscriptions").update(patch).eq("id", subscriptionId).select("*").single();
    return resultFrom(data as SubscriptionRow | null, error, "We could not find that subscription.");
  }

  async insertWebhookEvent(input: Omit<WebhookEventRow, "id" | "received_at" | "processed_at"> & { id?: string }): Promise<Result<WebhookEventRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const existing = await this.client.from("webhook_events").select("*").eq("provider", input.provider).eq("event_id", input.event_id).maybeSingle();
    if (existing.error) return err(databaseError(existing.error));
    if (existing.data) return ok(existing.data as WebhookEventRow);
    const { data, error } = await this.client.from("webhook_events").insert({ ...input, id: input.id ?? randomUUID() }).select("*").single();
    return resultFrom(data as WebhookEventRow | null, error);
  }

  async getWebhookEvent(provider: WebhookEventRow["provider"], eventId: string): Promise<Result<WebhookEventRow | null, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("webhook_events").select("*").eq("provider", provider).eq("event_id", eventId).maybeSingle();
    if (error && error.code !== "PGRST116") return err(databaseError(error));
    return ok((data as WebhookEventRow | null) ?? null);
  }

  async updateWebhookEvent(webhookEventId: string, patch: Partial<Pick<WebhookEventRow, "status" | "processed_at">>): Promise<Result<WebhookEventRow, AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("webhook_events").update(patch).eq("id", webhookEventId).select("*").single();
    return resultFrom(data as WebhookEventRow | null, error);
  }

  /** Lists recent webhook events newest-first (service-role only, capped at 1000 rows). */
  async listAllWebhookEvents(): Promise<Result<WebhookEventRow[], AppError>> {
    const allowed = serviceOnly(this.actor);
    if (!allowed.ok) return allowed;
    const { data, error } = await this.client.from("webhook_events").select("*").order("received_at", { ascending: false }).limit(1000);
    return error ? err(databaseError(error)) : ok(rows<WebhookEventRow>(data));
  }

  /**
   * Deletes mutable user workspace rows (favorites, versions, flyers, brand profile, upload sessions,
   * assets, AI requests), cancels active subscriptions, and anonymizes the profile while preserving
   * append-only financial history (`credit_ledger`, `payments`).
   */
  async deleteUserWorkspaceData(userId: string): Promise<Result<{ deletedAssets: AssetRow[] }, AppError>> {
    const allowed = ownerAllowed(this.actor, userId);
    if (!allowed.ok) return allowed;

    const assetsRes = await this.listAssets(userId);
    if (!assetsRes.ok) return assetsRes;

    // Delete dependent child rows before assets/profiles to respect foreign-key order.
    const delFav = await this.client.from("favorite_flyers").delete().eq("user_id", userId);
    if (delFav.error) return err(databaseError(delFav.error));
    const delVersions = await this.client.from("flyer_versions").delete().eq("user_id", userId);
    if (delVersions.error) return err(databaseError(delVersions.error));
    const delFlyers = await this.client.from("flyers").delete().eq("user_id", userId);
    if (delFlyers.error) return err(databaseError(delFlyers.error));
    const delBrand = await this.client.from("brand_profiles").delete().eq("user_id", userId);
    if (delBrand.error) return err(databaseError(delBrand.error));
    const delUploadSessions = await this.client.from("storage_upload_sessions").delete().eq("user_id", userId);
    if (delUploadSessions.error) return err(databaseError(delUploadSessions.error));
    const delAssets = await this.client.from("assets").delete().eq("user_id", userId);
    if (delAssets.error) return err(databaseError(delAssets.error));
    const cancelSubs = await this.client
      .from("subscriptions")
      .update({ status: "cancelled", cancel_at_period_end: true })
      .eq("user_id", userId)
      .neq("status", "cancelled");
    if (cancelSubs.error) return err(databaseError(cancelSubs.error));

    const delAi = await this.client.from("ai_requests").delete().eq("user_id", userId);
    if (delAi.error) return err(databaseError(delAi.error));

    // Tombstone profile attributes while keeping starter_credits_granted=true to prevent repeat starter grants.
    const anonProfile = await this.client
      .from("profiles")
      .update({
        business_name_default: null,
        business_type: null,
        onboarding_state: "not_started",
        is_admin: false,
        starter_credits_granted: true,
      })
      .eq("id", userId);
    if (anonProfile.error) return err(databaseError(anonProfile.error));

    return ok({ deletedAssets: assetsRes.value });
  }
}
