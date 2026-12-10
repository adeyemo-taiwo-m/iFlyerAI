"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, Eye, EyeOff, Loader2, Mail } from "lucide-react";

import {
  signInAction,
  signInWithPasswordAction,
  signUpWithPasswordAction,
} from "@/app/actions/flyers";
import { FluxLines } from "@/components/sharpflyer/flux-lines";
import { IFlyerAILogo } from "@/components/sharpflyer/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type AuthMode = "signin" | "signup";
type AuthMethod = "password" | "magic_link";

const JOURNEY_STEPS = [
  {
    step: 1,
    title: "Create your account",
  },
  {
    step: 2,
    title: "Set up your brand profile",
  },
  {
    step: 3,
    title: "Generate & export flyers",
  },
] as const;

export function AuthSignInForm({
  redirectTo,
  initialMode = "signin",
  initialNotice = null,
  initialError = null,
}: {
  redirectTo: string;
  initialMode?: AuthMode;
  initialNotice?: string | null;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = React.useState<AuthMode>(initialMode);
  const [method, setMethod] = React.useState<AuthMethod>(initialNotice ? "magic_link" : "password");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialError);
  const [notice, setNotice] = React.useState<string | null>(initialNotice);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    document.documentElement.dataset.authReady = "true";

    return () => {
      delete document.documentElement.dataset.authReady;
    };
  }, []);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setMethod("password");
    setError(null);
    setNotice(null);
  }

  function switchMethod(nextMethod: AuthMethod) {
    setMethod(nextMethod);
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      if (method === "magic_link") {
        const res = await signInAction({ email, redirectTo });
        if (!res.ok) {
          setError(res.error.message);
          setSubmitting(false);
          return;
        }
        setNotice(res.value.message);
        setSubmitting(false);
        return;
      }

      if (mode === "signup") {
        const res = await signUpWithPasswordAction({ email, password, redirectTo });
        if (!res.ok) {
          setError(res.error.message);
          setSubmitting(false);
          return;
        }
        if (res.value.signedIn) {
          router.push(res.value.redirectTo);
          router.refresh();
          return;
        }
        setNotice(res.value.message);
        setSubmitting(false);
        return;
      }

      const res = await signInWithPasswordAction({ email, password, redirectTo });
      if (!res.ok) {
        setError(res.error.message);
        setSubmitting(false);
        return;
      }
      router.push(res.value.redirectTo);
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
      setSubmitting(false);
    }
  }

  const formHeading =
    method === "magic_link"
      ? "Magic link sign in"
      : mode === "signup"
        ? "Join Us"
        : "Sign In";

  const submitLabel =
    method === "magic_link"
      ? submitting
        ? "Sending link…"
        : "Send magic link"
      : mode === "signup"
        ? submitting
          ? "Creating account…"
          : "Continue"
        : submitting
          ? "Signing in…"
          : "Continue";

  return (
    <div className="flex w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-border/60 bg-surface-raised p-3 shadow-2 sm:p-4 lg:flex-row">
      {/* Left showcase box with FluxLines background */}
      <aside className="relative flex flex-col justify-between overflow-hidden rounded-[22px] border border-border/70 bg-white p-6 sm:p-8 lg:min-h-[600px] lg:w-[48%]">
        <div className="flux-lines-fade-bottom pointer-events-auto absolute inset-0">
          <FluxLines
            colors={[
              "rgb(37, 99, 235)",
              "rgb(59, 130, 246)",
              "rgb(96, 165, 250)",
              "rgb(147, 197, 253)",
            ]}
            glow={2}
            rimWidth={0.2}
            lineWidth={1}
            flowDirection="down"
            mouseInteraction
            clickSwirl
            lightMode
            opacity={0.72}
          />
        </div>

        <div className="pointer-events-none relative z-10 flex flex-1 flex-col justify-between gap-12">
          <div className="flex items-center justify-between">
            <IFlyerAILogo size={26} variant="accent" />
          </div>

          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <h2 className="text-3xl font-semibold leading-tight tracking-tight text-[var(--color-primary-950)] sm:text-[34px]">
                {mode === "signup" ? (
                  <>
                    Start your <span className="text-brand">Journey</span>
                  </>
                ) : (
                  <>
                    Welcome <span className="text-brand">Back</span>
                  </>
                )}
              </h2>
              <p className="max-w-sm text-body text-[var(--color-primary-800)]/80">
                Follow these simple steps to set up your brand and export ready-to-post flyers.
              </p>
            </div>

            <ol className="hidden items-stretch gap-3 sm:flex">
              {JOURNEY_STEPS.map((item, idx) => {
                const isActive = idx === 0;
                return (
                  <li
                    key={item.step}
                    className={cn(
                      "flex flex-1 flex-col justify-between gap-4 rounded-[12px] p-4",
                      isActive
                        ? "bg-brand text-white shadow-1"
                        : "border border-[var(--color-primary-200)] bg-[var(--color-primary-50)] text-[var(--color-primary-900)]",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold",
                        isActive
                          ? "bg-white text-brand"
                          : "bg-[var(--color-primary-100)] text-[var(--color-primary-700)]",
                      )}
                    >
                      {item.step}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-medium leading-snug",
                        isActive ? "text-white" : "text-[var(--color-primary-900)]",
                      )}
                    >
                      {item.title}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </aside>

      {/* Right auth form panel */}
      <section className="flex flex-1 flex-col justify-center px-4 py-7 sm:px-10 sm:py-10">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <h1 className="text-h1 font-semibold text-foreground">{formHeading}</h1>
            {method === "magic_link" && (
              <p className="text-small text-muted-foreground">
                We&apos;ll email you a one-time link to open your workspace.
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="auth-email" className="text-small font-medium text-foreground">
                Email address
              </Label>
              <Input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="chidi@lagossolar.ng"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-invalid={Boolean(error)}
                className="h-11 rounded-xl border-transparent bg-surface px-3.5 focus-visible:border-ring"
                required
              />
            </div>

            {method === "password" && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="auth-password" className="text-small font-medium text-foreground">
                  Password
                </Label>
                <div className="relative flex items-center">
                  <Input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder={mode === "signup" ? "Create a password" : "Enter your password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    aria-invalid={Boolean(error)}
                    className="h-11 rounded-xl border-transparent bg-surface px-3.5 pr-11 focus-visible:border-ring"
                    minLength={mode === "signup" ? 6 : 1}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {mode === "signup" && (
                  <p className="text-small leading-relaxed text-muted-foreground">
                    At least 6 characters. Mix uppercase, lowercase, numbers, and symbols for a
                    stronger password.
                  </p>
                )}
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-danger-tint px-3.5 py-2.5 text-small text-danger-text"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </p>
            )}

            {notice && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl bg-surface px-3.5 py-2.5 text-small text-foreground"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-text" />
                <span>{notice}</span>
              </p>
            )}

            <Button
              type="submit"
              variant="brand"
              size="lg"
              className="mt-1 h-11 w-full rounded-xl"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting && <Loader2 className="animate-spin" />}
              <span>{submitLabel}</span>
            </Button>
          </form>

          <p className="text-center text-small text-muted-foreground">
            {mode === "signup" || method === "magic_link" ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="font-semibold text-brand-text hover:underline"
                >
                  Log in
                </button>
              </>
            ) : (
              <>
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="font-semibold text-brand-text hover:underline"
                >
                  Sign up
                </button>
              </>
            )}
          </p>

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-small text-muted-foreground">Or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          {method === "password" ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 w-full rounded-xl"
              onClick={() => switchMethod("magic_link")}
            >
              <Mail className="size-4" />
              <span>Continue with magic link</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-11 w-full rounded-xl"
              onClick={() => switchMethod("password")}
            >
              <span>Continue with email &amp; password</span>
            </Button>
          )}

          <p className="text-center text-small leading-relaxed text-muted-foreground">
            By continuing, I confirm that I have read and agree to the iFlyerAI{" "}
            <Link href="/privacy" className="text-brand-text hover:underline">
              Privacy Policy
            </Link>{" "}
            and{" "}
            <Link href="/terms" className="text-brand-text hover:underline">
              Terms of Service
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}
