import { requireAdmin, type AuthProviderOptions } from "@/server/auth";
import { summarizeAnalyticsEvents } from "@/server/analytics";
import { type CoreDataStoreState } from "@/server/db/client";
import { getRuntimeRepository } from "@/server/db/runtime";
import type { TemplateStatus } from "@/types/database";
import { err, ok, type Result } from "@/types/result";
import { createAppError, type AppError } from "@/lib/errors";
import { evaluateAlertsFromRows } from "@/server/observability/alerts";
import { summarizeAiCostRows } from "@/server/ai/cost";

/**
 * Updates a template version's publication status and writes an admin audit log entry.
 */
export async function updateTemplateStatus(
  templateId: string,
  version: number,
  status: TemplateStatus,
  options: AuthProviderOptions & { state?: CoreDataStoreState } = {},
): Promise<Result<true, AppError>> {
  const auth = await requireAdmin(options);
  if (!auth.ok) return auth;
  if (!Number.isInteger(version) || !templateId || !["draft", "published", "archived"].includes(status)) {
    return err(createAppError("VALIDATION_FAILED"));
  }
  const repo = getRuntimeRepository({ role: "service_role" }, options.state);
  const updated = await repo.updateTemplateStatus(templateId, version, status);
  if (!updated.ok) return updated;
  const audit = await repo.insertAuditLog({
    actor_user_id: auth.value.user.id,
    action: "template_status_changed",
    target_type: "template",
    target_id: `${templateId}@${version}`,
    metadata: { status },
  });
  if (!audit.ok) return audit;
  return ok(true);
}

/**
 * Aggregates admin KPIs, AI cost metrics, render health, and active alerts from the runtime repository.
 */
export async function getAdminDashboard(state?: CoreDataStoreState) {
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, state);
  const [
    usersRes,
    templatesRes,
    analyticsRes,
    aiRequestsRes,
    renderJobsRes,
    webhookEventsRes,
  ] = await Promise.all([
    serviceRepo.countProfiles(),
    serviceRepo.listTemplates({ includeUnpublished: true }),
    serviceRepo.listAllAnalyticsEvents(),
    serviceRepo.listAllAiRequests(),
    serviceRepo.listRenderJobs(),
    serviceRepo.listAllWebhookEvents(),
  ]);

  const templateRows = templatesRes.ok
    ? [...templatesRes.value].sort((a, b) => a.id.localeCompare(b.id) || b.version - a.version)
    : [];
  const analyticsRows = analyticsRes.ok ? analyticsRes.value : [];
  const aiRequests = aiRequestsRes.ok ? aiRequestsRes.value : [];
  const renderJobs = renderJobsRes.ok ? renderJobsRes.value : [];
  const webhookEvents = webhookEventsRes.ok ? webhookEventsRes.value : [];
  const analytics = summarizeAnalyticsEvents(analyticsRows);

  return {
    users: usersRes.ok ? usersRes.value : 0,
    templates: templateRows.filter((template) => template.status === "published").length,
    templateRows,
    analytics,
    ai: {
      requests: aiRequests.length,
      costUsd: aiRequests.reduce((total, request) => total + (request.cost_usd ?? 0), 0),
      daily: summarizeAiCostRows(aiRequests, { exportedFlyers: analytics.exports.succeeded }),
    },
    render: {
      total: renderJobs.length,
      failures: renderJobs.filter((job) => job.result === "failed").length,
    },
    alerts: evaluateAlertsFromRows({
      renderJobs,
      webhookEvents,
      analyticsEvents: analyticsRows,
      aiRequests,
    }),
  };
}

