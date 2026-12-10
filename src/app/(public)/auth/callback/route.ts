import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

import { ensureUserBootstrapped } from "@/server/auth";
import { getSupabaseServerClient } from "@/server/supabase/server";

const EMAIL_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const otpType = requestUrl.searchParams.get("type");
  const rawNext = requestUrl.searchParams.get("next") || "/app";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/app";

  const supabase = await getSupabaseServerClient();

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (data.user) {
        await ensureUserBootstrapped({
          id: data.user.id,
          email: data.user.email ?? "",
          emailVerified: Boolean(data.user.email_confirmed_at),
          phone: data.user.phone ?? undefined,
        });
      }
      return NextResponse.redirect(new URL(next, requestUrl.origin));
    }
  } else if (tokenHash && otpType && EMAIL_OTP_TYPES.has(otpType as EmailOtpType)) {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: otpType as EmailOtpType,
    });
    if (!error) {
      if (data.user) {
        await ensureUserBootstrapped({
          id: data.user.id,
          email: data.user.email ?? "",
          emailVerified: Boolean(data.user.email_confirmed_at),
          phone: data.user.phone ?? undefined,
        });
      }
      return NextResponse.redirect(new URL(next, requestUrl.origin));
    }
  }

  return NextResponse.redirect(new URL("/auth?error=callback", requestUrl.origin));
}
