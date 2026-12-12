import { beforeEach, describe, expect, it, vi } from "vitest";

import { getAdminDashboard } from "@/server/admin";
import { enforceEndpointRateLimit, resetAuthRateLimits } from "@/server/auth/rate-limit";
import { CoreRepository, createCoreDataStoreState } from "@/server/db/client";
import { readBoundedRequestBytes } from "@/server/http/read-bounded-body";
import { HttpRenderClient } from "@/server/render/client";

describe("Runtime hardening: bounded body, rate limiting, render retries, and admin dashboard", () => {
  beforeEach(() => {
    resetAuthRateLimits();
    vi.restoreAllMocks();
  });

  it("rejects both declared and streamed payloads exceeding maxBytes", async () => {
    const oversizedHeaderReq = new Request("https://example.test/upload", {
      method: "POST",
      headers: { "content-length": "2048" },
      body: "small",
    });
    const headerRes = await readBoundedRequestBytes(oversizedHeaderReq, 1024);
    expect(headerRes.ok).toBe(false);
    if (!headerRes.ok) expect(headerRes.error.code).toBe("UPLOAD_INVALID");

    // Spoofed/missing Content-Length with a streamed body larger than the cap
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(600));
        controller.enqueue(new Uint8Array(600));
        controller.close();
      },
    });
    const streamedReq = new Request("https://example.test/upload", {
      method: "POST",
      body: stream,
      duplex: "half",
    } as RequestInit);
    const streamRes = await readBoundedRequestBytes(streamedReq, 1024);
    expect(streamRes.ok).toBe(false);
    if (!streamRes.ok) expect(streamRes.error.code).toBe("UPLOAD_INVALID");

    const okReq = new Request("https://example.test/upload", {
      method: "POST",
      body: "hello",
    });
    const okRes = await readBoundedRequestBytes(okReq, 1024);
    expect(okRes.ok).toBe(true);
    if (okRes.ok) expect(okRes.value.toString("utf8")).toBe("hello");
  });

  it("throttles endpoint requests once the window allowance is exhausted", () => {
    for (let i = 0; i < 3; i += 1) {
      const allowed = enforceEndpointRateLimit({
        scope: "analytics:user",
        key: "user-1",
        maxAllowed: 3,
        windowMs: 60_000,
        nowMs: 1_000,
      });
      expect(allowed.ok).toBe(true);
    }

    const blocked = enforceEndpointRateLimit({
      scope: "analytics:user",
      key: "user-1",
      maxAllowed: 3,
      windowMs: 60_000,
      nowMs: 1_500,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error.code).toBe("RATE_LIMITED");
  });

  it("retries HttpRenderClient once on transient 503 and fails fast on TimeoutError", async () => {
    const validReq = {
      jobId: "job-1",
      templateId: "uploaded-solar-energy",
      templateVersion: 1,
      format: "ig_post" as const,
      scale: 1 as const,
      content: {
        format: "ig_post" as const,
        themeId: "uploaded-default",
        headline: "Solar Deal",
        body: "Clean inverter setup",
        price: 150_000_00,
        currency: "NGN",
        phone: "+2348031234567",
        businessName: "Sun Co",
        productImageAssetIds: [],
        imagePosition: { x: 0, y: 0 },
      },
      assets: { productImageUrls: [] },
      themeId: "uploaded-default",
      purpose: "preview" as const,
      fileType: "png" as const,
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            jobId: "job-1",
            ok: true,
            outputBase64: Buffer.from("png-bytes").toString("base64"),
            warnings: [],
            errors: [],
            metrics: { durationMs: 25, minFontSizeUsed: 16 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const client = new HttpRenderClient("https://render.test", "secret", 5_000);
    const retryRes = await client.render(validReq);
    expect(retryRes.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const timeoutErr = new Error("timed out");
    timeoutErr.name = "TimeoutError";
    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(timeoutErr);
    vi.stubGlobal("fetch", timeoutFetch);

    const timeoutRes = await client.render(validReq);
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutFetch).toHaveBeenCalledTimes(1);
  });

  it("aggregates admin dashboard metrics asynchronously from repository rows", async () => {
    const state = createCoreDataStoreState();
    const repo = new CoreRepository({ role: "service_role" }, state);
    repo.insertProfile({ id: "11111111-1111-4111-8111-111111111111" });
    repo.insertAnalyticsEvent({ user_id: "11111111-1111-4111-8111-111111111111", event: "export_succeeded", properties: {}, correlation_id: null });
    repo.insertAiRequest({
      user_id: "11111111-1111-4111-8111-111111111111",
      flyer_id: null,
      kind: "copy_suggestions",
      provider: "test",
      model: "test-model",
      usage: {},
      cost_usd: 0.02,
      pricing_checked_at: "2026-12-10",
      latency_ms: 120,
      status: "succeeded",
      error_code: null,
    });

    const dashboard = await getAdminDashboard(state);
    expect(dashboard.users).toBe(1);
    expect(dashboard.analytics.exports.succeeded).toBe(1);
    expect(dashboard.ai.requests).toBe(1);
    expect(dashboard.ai.costUsd).toBe(0.02);
  });
});
