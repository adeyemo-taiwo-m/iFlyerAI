import { Suspense } from "react";

import { AuthSignInForm } from "@/app/(public)/auth/auth-form";

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; sent?: string; error?: string; mode?: string }>;
}) {
  const resolved = await searchParams;
  const rawNext = resolved.next ?? "/app";
  const redirectTo = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/app";
  const initialNotice =
    resolved.sent === "1"
      ? "If that email address can receive mail, we sent a sign-in link. Check your inbox."
      : null;
  const initialError =
    resolved.error === "callback"
      ? "That sign-in link is invalid or expired. Try signing in again."
      : null;
  const initialMode = resolved.mode === "signup" ? "signup" : "signin";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-surface-sunken px-4 py-6 sm:px-6 sm:py-10">
      <Suspense fallback={null}>
        <AuthSignInForm
          redirectTo={redirectTo}
          initialMode={initialMode}
          initialNotice={initialNotice}
          initialError={initialError}
        />
      </Suspense>
    </main>
  );
}
