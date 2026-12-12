import { NextResponse, type NextRequest } from "next/server";

import { requireUser } from "@/server/auth";
import { enforceEndpointRateLimit } from "@/server/auth/rate-limit";
import { readBoundedRequestBytes } from "@/server/http/read-bounded-body";
import { uploadBytesToSession } from "@/server/storage";
import { uploadSupabaseBytesToSession } from "@/server/storage/supabase";

const MAX_UPLOAD_BODY_BYTES = 10 * 1024 * 1024;
const UPLOAD_RATE_WINDOW_MS = 60 * 1000;
const MAX_UPLOADS_PER_MINUTE = 30;

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ uploadId: string }> },
) {
  const authRes = await requireUser();
  if (!authRes.ok) {
    return NextResponse.json({ ok: false, error: authRes.error }, { status: 401 });
  }

  // Rate-limit upload attempts per user and client IP before buffering any request bytes.
  const userLimit = enforceEndpointRateLimit({
    scope: "upload:user",
    key: authRes.value.user.id,
    maxAllowed: MAX_UPLOADS_PER_MINUTE,
    windowMs: UPLOAD_RATE_WINDOW_MS,
  });
  if (!userLimit.ok) {
    return NextResponse.json({ ok: false, error: userLimit.error }, { status: 429 });
  }

  const ipLimit = enforceEndpointRateLimit({
    scope: "upload:ip",
    key: clientIp(request),
    maxAllowed: MAX_UPLOADS_PER_MINUTE * 2,
    windowMs: UPLOAD_RATE_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return NextResponse.json({ ok: false, error: ipLimit.error }, { status: 429 });
  }

  const { uploadId } = await context.params;
  const bytesRes = await readBoundedRequestBytes(request, MAX_UPLOAD_BODY_BYTES);
  if (!bytesRes.ok) {
    const status = bytesRes.error.code === "UPLOAD_INVALID" ? 413 : 400;
    return NextResponse.json({ ok: false, error: bytesRes.error }, { status });
  }

  const uploadRes = process.env.NODE_ENV === "test"
    ? uploadBytesToSession(authRes.value.user.id, uploadId, bytesRes.value)
    : await uploadSupabaseBytesToSession(authRes.value.user.id, uploadId, bytesRes.value);
  if (!uploadRes.ok) {
    const status = uploadRes.error.code === "FORBIDDEN" ? 403 : uploadRes.error.code === "NOT_FOUND" ? 404 : 400;
    return NextResponse.json({ ok: false, error: uploadRes.error }, { status });
  }

  return NextResponse.json({ ok: true, value: uploadRes.value });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ uploadId: string }> },
) {
  return PUT(request, context);
}
