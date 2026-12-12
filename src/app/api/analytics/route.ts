import { NextResponse } from "next/server";

import { requireUser } from "@/server/auth";
import { enforceEndpointRateLimit } from "@/server/auth/rate-limit";
import { track } from "@/server/analytics";
import { readBoundedRequestBytes } from "@/server/http/read-bounded-body";

const MAX_ANALYTICS_BODY_BYTES = 8 * 1024;
const ANALYTICS_RATE_WINDOW_MS = 60 * 1000;
const MAX_ANALYTICS_EVENTS_PER_MINUTE = 60;

export async function POST(request: Request): Promise<Response> {
  const auth = await requireUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error.code }, { status: auth.error.code === "UNAUTHENTICATED" ? 401 : 403 });

  // Throttle analytics events per user and enforce an 8 KB streamed body cap to protect DB capacity.
  const limitRes = enforceEndpointRateLimit({
    scope: "analytics:user",
    key: auth.value.user.id,
    maxAllowed: MAX_ANALYTICS_EVENTS_PER_MINUTE,
    windowMs: ANALYTICS_RATE_WINDOW_MS,
  });
  if (!limitRes.ok) return NextResponse.json({ error: limitRes.error.code }, { status: 429 });

  const bytesRes = await readBoundedRequestBytes(request, MAX_ANALYTICS_BODY_BYTES);
  if (!bytesRes.ok) {
    return NextResponse.json(
      { error: bytesRes.error.code },
      { status: bytesRes.error.code === "UPLOAD_INVALID" ? 413 : 400 },
    );
  }

  try {
    const body = JSON.parse(bytesRes.value.toString("utf8")) as {
      event?: unknown;
      properties?: unknown;
      correlationId?: unknown;
    };
    if (typeof body.event !== "string") return NextResponse.json({ error: "Invalid event" }, { status: 400 });
    const result = await track(body.event as never, body.properties, {
      userId: auth.value.user.id,
      correlationId: typeof body.correlationId === "string" ? body.correlationId.slice(0, 200) : undefined,
    });
    if (!result.ok) return NextResponse.json({ error: result.error.code }, { status: 400 });
    return new Response(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

