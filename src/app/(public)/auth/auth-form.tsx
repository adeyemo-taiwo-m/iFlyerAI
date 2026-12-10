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
      ? "Check your inbox"
      : mode === "signup"
        ? "Create your account"
        : "Welcome back";

  const formDescription =
    method === "magic_link"
      ? "We'll email you a one-time link to open your workspace."
      : mode === "signup"
        ? "Set up your workspace and start making flyers you can post today."
        : "Sign in to keep working on your next flyer.";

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
    <div className="flex w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-border/60 bg-background p-3 shadow-2 sm:p-4 lg:flex-row">
      {/* Left showcase box with FluxLines background */}
      <aside className="relative flex flex-col justify-between overflow-hidden rounded-[20px] border border-border/70 bg-background p-6 sm:p-8 lg:min-h-[600px] lg:w-[48%]">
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
              <h2 className="text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-[34px]">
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
              <p className="max-w-sm text-body text-muted-foreground">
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
                        : "border border-border bg-surface text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-semibold",
                        isActive
                          ? "bg-white text-brand"
                          : "bg-surface-2 text-muted-foreground",
                      )}
                    >
                      {item.step}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-medium leading-snug",
                        isActive ? "text-white" : "text-foreground",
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
      <section className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-10 sm:py-10">
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-2 text-center">
              <h1 className="text-[24px] font-semibold leading-[1.2] tracking-[-0.022em] text-foreground sm:text-[30px]">
                {formHeading}
              </h1>
              <p className="text-small leading-relaxed text-muted-foreground">{formDescription}</p>
            </div>

            <div className="flex rounded-full bg-surface p-1" role="tablist" aria-label="Account access">
              {(["signin", "signup"] as const).map((tab) => {
                const isActive = mode === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => switchMode(tab)}
                    className={cn(
                      "flex h-10 flex-1 items-center justify-center rounded-full text-callout transition-[background-color,box-shadow,color] duration-150 ease-standard focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      isActive
                        ? "bg-background text-foreground shadow-1"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab === "signin" ? "Sign in" : "Sign up"}
                  </button>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
            <div className="flex flex-col gap-2">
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
                className="h-12 rounded-xl border-transparent bg-surface px-4 text-body hover:border-transparent focus:border-transparent focus-visible:border-transparent focus-visible:ring-[3px] focus-visible:ring-brand/20 sm:h-11"
                required
              />
            </div>

            {method === "password" && (
              <div className="flex flex-col gap-2">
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
                    className="h-12 rounded-xl border-transparent bg-surface px-4 pr-12 text-body hover:border-transparent focus:border-transparent focus-visible:border-transparent focus-visible:ring-[3px] focus-visible:ring-brand/20 sm:h-11"
                    minLength={mode === "signup" ? 6 : 1}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? <EyeOff className="size-5" strokeWidth={1.75} /> : <Eye className="size-5" strokeWidth={1.75} />}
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
                className="flex items-start gap-3 rounded-2xl bg-danger-tint p-4 text-small text-danger-text"
              >
                <CircleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
                <span>{error}</span>
              </p>
            )}

            {notice && (
              <p
                role="status"
                className="flex items-start gap-3 rounded-2xl bg-info-tint p-4 text-small text-brand-text"
              >
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-text" strokeWidth={1.75} />
                <span>{notice}</span>
              </p>
            )}

            <Button
              type="submit"
              variant="brand"
              size="lg"
              className="mt-1 w-full"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting && <Loader2 className="animate-spin" strokeWidth={1.75} />}
              <span>{submitLabel}</span>
            </Button>
          </form>

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-caption text-muted-foreground">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          {method === "password" ? (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => switchMethod("magic_link")}
            >
              <Mail className="size-5" strokeWidth={1.75} />
              <span>Continue with magic link</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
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
