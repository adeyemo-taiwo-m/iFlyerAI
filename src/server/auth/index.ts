import { createHmac } from "node:crypto";
import { z } from "zod";

import { STARTER_FREE_CREDITS } from "@/config/pricing";
import { readServerEnv } from "@/lib/env";
import { createAppError, type AppError } from "@/lib/errors";
import { enforceAuthRateLimit } from "@/server/auth/rate-limit";
import { grantCredits } from "@/server/credits";
import { type CoreDataStoreState } from "@/server/db/client";
import { getRuntimeRepository } from "@/server/db/runtime";
import { getSupabaseServerClient } from "@/server/supabase/server";
import type { ProfileRow } from "@/types/database";
import { err, ok, type Result } from "@/types/result";

export const AUTH_ACCESS_COOKIE = "sb-access-token";
export const AUTH_ADMIN_COOKIE = "sf-admin-session";

export type SessionUser = {
  id: string;
  email: string;
  emailVerified: boolean;
  phone?: string;
};

function getSessionSecret(): string {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    // Never fall back to a static signing key in production; dev/test falls back for local harness isolation.
    if (process.env.NODE_ENV === "production") {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for session signing in production.");
    }
    return "local-dev-session-secret";
  }
  return secret;
}

/**
 * Encodes a signed session token for local/dev and server-verified sessions.
 */
export function encodeSessionToken(user: SessionUser): string {
  const payload = Buffer.from(JSON.stringify(user), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSessionSecret()).update(payload).digest("hex").slice(0, 32);
  return `${payload}.${sig}`;
}

/**
 * Decodes and verifies a signed session token.
 */
export function decodeSessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = createHmac("sha256", getSessionSecret()).update(payload).digest("hex").slice(0, 32);
  if (sig !== expectedSig) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionUser;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.email !== "string") {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      emailVerified: Boolean(parsed.emailVerified),
      phone: parsed.phone,
    };
  } catch {
    return null;
  }
}

async function readSessionUserFromCookies(): Promise<SessionUser | null> {
  if (process.env.NODE_ENV !== "test") {
    try {
      const supabase = await getSupabaseServerClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) return null;
      return {
        id: data.user.id,
        email: data.user.email ?? "",
        emailVerified: Boolean(data.user.email_confirmed_at),
        phone: data.user.phone ?? undefined,
      };
    } catch {
      return null;
    }
  }

  try {
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const raw = cookieStore.get(AUTH_ACCESS_COOKIE)?.value;
    return decodeSessionToken(raw);
  } catch {
    return null;
  }
}

export type AuthenticatedContext = {
  user: SessionUser;
  profile: ProfileRow;
};

export type AuthProviderOptions = {
  sessionUser?: SessionUser | null;
  state?: CoreDataStoreState;
};

const emailLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  ip: z.string().trim().min(1),
  redirectTo: z.string().optional(),
});

const emailPasswordSignInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  ip: z.string().trim().min(1),
});

const emailPasswordSignUpSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  ip: z.string().trim().min(1),
  redirectTo: z.string().optional(),
});

function sanitizeLocalRedirect(redirectPath?: string): string {
  return redirectPath && redirectPath.startsWith("/") && !redirectPath.startsWith("//")
    ? redirectPath
    : "/app";
}

function ensureNonBrowser(): void {
  if (typeof window !== "undefined") {
    throw new Error("Server auth helpers cannot be imported or called in browser code.");
  }
}

/**
 * Ensures the signed-in user has a `profiles` row and receives their one-time starter credit grant
 * (`STARTER_FREE_CREDITS`, Decision D8) idempotently through `grantCredits`.
 */
export async function ensureUserBootstrapped(
  user: SessionUser,
  state?: CoreDataStoreState,
): Promise<Result<ProfileRow, AppError>> {
  ensureNonBrowser();
  const serviceRepo = getRuntimeRepository({ role: "service_role" }, state);

  let profileRes = await serviceRepo.getProfile(user.id);
  if (!profileRes.ok) {
    profileRes = await serviceRepo.insertProfile({
      id: user.id,
      onboarding_state: "not_started",
      theme_preference: "system",
      is_admin: false,
      starter_credits_granted: false,
    });
    if (!profileRes.ok) return profileRes;
  }

  let profile = profileRes.value;
  if (!profile.starter_credits_granted) {
    const grantRes = await grantCredits(
      user.id,
      STARTER_FREE_CREDITS,
      "grant",
      `starter-grant:${user.id}`,
      { state, actor: { role: "service_role" } },
    );
    if (!grantRes.ok) return grantRes;

    const updatedRes = await serviceRepo.updateProfile(user.id, {
      starter_credits_granted: true,
    });
    if (!updatedRes.ok) return updatedRes;
    profile = updatedRes.value;
  }

  return ok(profile);
}

/**
 * Requires an authenticated user session, bootstraps their profile and one-time starter credits on first sign-in,
 * and returns the verified user + profile context.
 */
export async function requireUser(
  options: AuthProviderOptions = {},
): Promise<Result<AuthenticatedContext, AppError>> {
  ensureNonBrowser();
  const user =
    options.sessionUser !== undefined
      ? options.sessionUser
      : await readSessionUserFromCookies();
  if (!user || !user.id.trim()) {
    return err(createAppError("UNAUTHENTICATED"));
  }

  const profileRes = await ensureUserBootstrapped(user, options.state);
  if (!profileRes.ok) return profileRes;

  return ok({
    user,
    profile: profileRes.value,
  });
}

/**
 * Enforces that a user is authenticated AND has a verified account (required before flyer export per PRD 7.7).
 */
export async function requireVerifiedUser(
  options: AuthProviderOptions = {},
): Promise<Result<AuthenticatedContext, AppError>> {
  const authRes = await requireUser(options);
  if (!authRes.ok) return authRes;

  if (!authRes.value.user.emailVerified) {
    return err(
      createAppError("FORBIDDEN", "Verify your email address before exporting a flyer."),
    );
  }

  return authRes;
}

/**
 * Enforces that a user is authenticated AND has the server-side `is_admin` flag on their profile.
 * Never trusts client claims for admin authorization.
 */
export async function requireAdmin(
  options: AuthProviderOptions = {},
): Promise<Result<AuthenticatedContext, AppError>> {
  const authRes = await requireUser(options);
  if (!authRes.ok) return authRes;

  if (!authRes.value.profile.is_admin) {
    return err(createAppError("FORBIDDEN"));
  }

  return authRes;
}

/**
 * Enforces ownership of a resource on top of authentication.
 */
export async function requireResourceOwner(
  resourceUserId: string,
  options: AuthProviderOptions = {},
): Promise<Result<AuthenticatedContext, AppError>> {
  const authRes = await requireUser(options);
  if (!authRes.ok) return authRes;

  if (authRes.value.user.id !== resourceUserId) {
    return err(createAppError("FORBIDDEN"));
  }

  return authRes;
}

export type MagicLinkResponse = {
  sent: true;
  message: string;
};

const UNIFORM_MAGIC_LINK_MESSAGE =
  "If that email address can receive mail, we sent a sign-in link. Check your inbox.";

export type PasswordSignInResult = {
  user: SessionUser;
};

export type PasswordSignUpResult = {
  signedIn: boolean;
  requiresEmailConfirmation: boolean;
  message: string;
  user?: SessionUser;
};

type SupabaseAuthUserShape = {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
  phone?: string | null;
};

function toSessionUser(authUser: SupabaseAuthUserShape, fallbackEmail: string): SessionUser {
  return {
    id: authUser.id,
    email: authUser.email ?? fallbackEmail,
    emailVerified: Boolean(authUser.email_confirmed_at),
    phone: authUser.phone ?? undefined,
  };
}

/**
 * Signs in an existing user with email + password via Supabase Auth.
 */
export async function signInWithPassword(
  rawInput: unknown,
  options?: {
    signIn?: (input: {
      email: string;
      password: string;
    }) => Promise<{ user: SupabaseAuthUserShape | null; errorMessage?: string }>;
    state?: CoreDataStoreState;
    nowMs?: number;
  },
): Promise<Result<PasswordSignInResult, AppError>> {
  ensureNonBrowser();
  const parsed = emailPasswordSignInSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Check your email and password and try again.",
      ),
    );
  }

  const rateCheck = enforceAuthRateLimit({
    identifier: parsed.data.email,
    ip: parsed.data.ip,
    nowMs: options?.nowMs,
  });
  if (!rateCheck.ok) return rateCheck;

  let authUser: SupabaseAuthUserShape | null = null;
  let errorMessage: string | undefined;

  if (options?.signIn) {
    const res = await options.signIn({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    authUser = res.user;
    errorMessage = res.errorMessage;
  } else {
    try {
      const supabase = await getSupabaseServerClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      authUser = data.user;
      errorMessage = error?.message;
    } catch {
      return err(createAppError("INTERNAL", "Could not reach authentication service. Try again."));
    }
  }

  if (errorMessage || !authUser) {
    if (errorMessage?.toLowerCase().includes("email not confirmed")) {
      return err(
        createAppError(
          "UNAUTHENTICATED",
          "Confirm your email address from your inbox before signing in.",
        ),
      );
    }
    return err(createAppError("UNAUTHENTICATED", "Incorrect email or password."));
  }

  const sessionUser = toSessionUser(authUser, parsed.data.email);
  const bootstrapRes = await ensureUserBootstrapped(sessionUser, options?.state);
  if (!bootstrapRes.ok) return bootstrapRes;

  return ok({ user: sessionUser });
}

/**
 * Creates a new account with email + password via Supabase Auth.
 * If email confirmation is disabled in Supabase, establishes an immediate session and bootstraps credits.
 * If email confirmation is enabled, sends the confirmation link pointing to `/auth/callback`.
 */
export async function signUpWithPassword(
  rawInput: unknown,
  options?: {
    signUp?: (input: {
      email: string;
      password: string;
      emailRedirectTo: string;
    }) => Promise<{
      user: SupabaseAuthUserShape | null;
      hasSession: boolean;
      errorMessage?: string;
    }>;
    state?: CoreDataStoreState;
    nowMs?: number;
  },
): Promise<Result<PasswordSignUpResult, AppError>> {
  ensureNonBrowser();
  const parsed = emailPasswordSignUpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError(
        "VALIDATION_FAILED",
        parsed.error.issues[0]?.message ?? "Check your email and password and try again.",
      ),
    );
  }

  const rateCheck = enforceAuthRateLimit({
    identifier: parsed.data.email,
    ip: parsed.data.ip,
    nowMs: options?.nowMs,
  });
  if (!rateCheck.ok) return rateCheck;

  const safePath = sanitizeLocalRedirect(parsed.data.redirectTo);
  let callbackUrl: URL;
  try {
    const appUrl = options?.signUp
      ? (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000")
      : readServerEnv().NEXT_PUBLIC_APP_URL;
    callbackUrl = new URL("/auth/callback", appUrl);
    callbackUrl.searchParams.set("next", safePath);
  } catch {
    return err(
      createAppError(
        "INTERNAL",
        "Authentication is not configured. Check your Supabase environment variables and try again.",
      ),
    );
  }

  let authUser: SupabaseAuthUserShape | null = null;
  let hasSession = false;
  let errorMessage: string | undefined;

  if (options?.signUp) {
    const res = await options.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      emailRedirectTo: callbackUrl.toString(),
    });
    authUser = res.user;
    hasSession = res.hasSession;
    errorMessage = res.errorMessage;
  } else {
    try {
      const supabase = await getSupabaseServerClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: callbackUrl.toString(),
        },
      });
      authUser = data.user;
      hasSession = Boolean(data.session);
      errorMessage = error?.message;
    } catch {
      return err(createAppError("INTERNAL", "Could not reach authentication service. Try again."));
    }
  }

  if (errorMessage) {
    const lower = errorMessage.toLowerCase();
    if (lower.includes("rate limit") || lower.includes("too many")) {
      return err(createAppError("RATE_LIMITED"));
    }
    if (lower.includes("password")) {
      return err(
        createAppError("VALIDATION_FAILED", "Choose a stronger password (at least 6 characters)."),
      );
    }
    if (lower.includes("already registered") || lower.includes("already exists")) {
      return err(
        createAppError(
          "VALIDATION_FAILED",
          "An account with that email already exists. Try signing in instead.",
        ),
      );
    }
    return err(createAppError("VALIDATION_FAILED", "Could not create your account. Try again."));
  }

  if (hasSession && authUser) {
    const sessionUser = toSessionUser(authUser, parsed.data.email);
    const bootstrapRes = await ensureUserBootstrapped(sessionUser, options?.state);
    if (!bootstrapRes.ok) return bootstrapRes;

    return ok({
      signedIn: true,
      requiresEmailConfirmation: false,
      message: "Account created.",
      user: sessionUser,
    });
  }

  return ok({
    signedIn: false,
    requiresEmailConfirmation: true,
    message: "Check your inbox to confirm your email address, then you'll be signed in.",
  });
}

/**
 * Requests a Supabase Auth magic link (Decision D4).
 * - Rate-limited per email and per IP.
 * - Always returns a uniform response so login/recovery flows never reveal whether an account exists.
 */
export async function requestEmailMagicLink(
  rawInput: unknown,
  options?: { sendOtp?: (email: string) => Promise<void>; nowMs?: number },
): Promise<Result<MagicLinkResponse, AppError>> {
  ensureNonBrowser();
  const parsed = emailLoginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return err(
      createAppError("VALIDATION_FAILED", parsed.error.issues[0]?.message ?? "Enter a valid email address."),
    );
  }

  const rateCheck = enforceAuthRateLimit({
    identifier: parsed.data.email,
    ip: parsed.data.ip,
    nowMs: options?.nowMs,
  });
  if (!rateCheck.ok) return rateCheck;

  try {
    if (options?.sendOtp) {
      await options.sendOtp(parsed.data.email);
    } else if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
      const env = readServerEnv();
      const callbackUrl = new URL("/auth/callback", env.NEXT_PUBLIC_APP_URL);
      callbackUrl.searchParams.set("next", sanitizeLocalRedirect(parsed.data.redirectTo));
      const supabase = await getSupabaseServerClient();
      await supabase.auth.signInWithOtp({
        email: parsed.data.email,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: callbackUrl.toString(),
        },
      });
    }
  } catch {
    // Swallow provider existence/lookup errors so response never reveals account existence
  }

  return ok({
    sent: true,
    message: UNIFORM_MAGIC_LINK_MESSAGE,
  });
}

/**
 * Builds the Google OAuth sign-in URL via Supabase Auth (Decision D4).
 */
export function getGoogleSignInUrl(redirectPath = "/app"): Result<string, AppError> {
  ensureNonBrowser();
  const env = readServerEnv();
  const safePath = sanitizeLocalRedirect(redirectPath);
  const callbackUrl = new URL("/auth/callback", env.NEXT_PUBLIC_APP_URL);
  callbackUrl.searchParams.set("next", safePath);

  const authUrl = new URL("/auth/v1/authorize", env.NEXT_PUBLIC_SUPABASE_URL);
  authUrl.searchParams.set("provider", "google");
  authUrl.searchParams.set("redirect_to", callbackUrl.toString());

  return ok(authUrl.toString());
}

export { evaluateRouteProtection } from "@/lib/route-protection";
