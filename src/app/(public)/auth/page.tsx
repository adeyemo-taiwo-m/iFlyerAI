import { Suspense } from "react";

import { AuthSignInForm } from "@/app/(public)/auth/auth-form";
import { FluxLines } from "@/components/sharpflyer/flux-lines";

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
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-4 py-6 sm:px-6 sm:py-10">
      <div className="pointer-events-auto absolute inset-0 z-0">
        <FluxLines
          colors={[
            "rgb(37, 99, 235)",
            "rgb(59, 130, 246)",
            "rgb(96, 165, 250)",
            "rgb(147, 197, 253)",
          ]}
          glow={1.6}
          rimWidth={0.2}
          lineWidth={1}
          flowDirection="down"
          mouseInteraction
          clickSwirl
          lightMode
          opacity={0.35}
        />
      </div>
      <div className="relative z-10 flex w-full justify-center">
        <Suspense fallback={null}>
          <AuthSignInForm
            redirectTo={redirectTo}
            initialMode={initialMode}
            initialNotice={initialNotice}
            initialError={initialError}
          />
        </Suspense>
      </div>
    </main>
  );
}
