import type { CoreDataStoreState } from "@/server/db/client";
import type { AiRequestRow, AnalyticsEventRow, RenderJobRow, WebhookEventRow } from "@/types/database";

export type ObservabilityAlert = {
  key: "render_failures" | "webhook_failures" | "ai_cost_per_export";
  severity: "warning" | "critical";
  message: string;
};

/** Evaluates operational health alerts from persisted render, webhook, analytics, and AI rows. */
export function evaluateAlertsFromRows(input: {
  renderJobs: RenderJobRow[];
  webhookEvents: WebhookEventRow[];
  analyticsEvents: AnalyticsEventRow[];
  aiRequests: AiRequestRow[];
}): ObservabilityAlert[] {
  const alerts: ObservabilityAlert[] = [];
  if (input.renderJobs.length >= 10) {
    const failures = input.renderJobs.filter((job) => job.result === "failed").length;
    if (failures / input.renderJobs.length > 0.1) alerts.push({ key: "render_failures", severity: "critical", message: `${failures} of ${input.renderJobs.length} recent render jobs failed.` });
  }
  if (input.webhookEvents.some((event) => event.status === "failed")) alerts.push({ key: "webhook_failures", severity: "critical", message: "At least one payment webhook failed and needs review." });
  const exports = input.analyticsEvents.filter((event) => event.event === "export_succeeded").length;
  const cost = input.aiRequests.reduce((total, request) => total + (request.cost_usd ?? 0), 0);
  const ceiling = Number(process.env.AI_COST_PER_EXPORT_ALERT_USD ?? "0");
  if (ceiling > 0 && exports > 0 && cost / exports > ceiling) alerts.push({ key: "ai_cost_per_export", severity: "warning", message: `AI cost per exported flyer is $${(cost / exports).toFixed(4)}.` });
  return alerts;
}

/** Convenience wrapper for tests evaluating alerts directly from `CoreDataStoreState`. */
export function evaluateAlerts(state: CoreDataStoreState): ObservabilityAlert[] {
  return evaluateAlertsFromRows({
    renderJobs: Array.from(state.renderJobs.values()),
    webhookEvents: Array.from(state.webhookEvents.values()),
    analyticsEvents: Array.from(state.analyticsEvents.values()),
    aiRequests: Array.from(state.aiRequests.values()),
  });
}
