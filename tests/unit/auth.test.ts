import { beforeEach, describe, expect, it } from "vitest";

import { STARTER_FREE_CREDITS } from "@/config/pricing";
import {
  evaluateRouteProtection,
  requestEmailMagicLink,
  requireAdmin,
  requireResourceOwner,
  requireUser,
  requireVerifiedUser,
  signInWithPassword,
  signUpWithPassword,
} from "@/server/auth";
import { resetAuthRateLimits } from "@/server/auth/rate-limit";
import { getBalance } from "@/server/credits";
import { CoreRepository, createCoreDataStoreState } from "@/server/db/client";

const USER_A = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "chidi@solar.ng",
  emailVerified: true,
};

const USER_B_UNVERIFIED = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "tunde@solar.ng",
  emailVerified: false,
};

describe("Step 3.3: Authentication, route protection, rate limiting, and starter credits", () => {
  let state = createCoreDataStoreState();

  beforeEach(() => {
    state = createCoreDataStoreState();
    resetAuthRateLimits();
  });

  it("denies unauthenticated access on requireUser, requireVerifiedUser, and requireAdmin", async () => {
    const u1 = await requireUser({ sessionUser: null, state });
    const u2 = await requireVerifiedUser({ sessionUser: null, state });
    const u3 = await requireAdmin({ sessionUser: null, state });

    expect(u1.ok).toBe(false);
    expect(u2.ok).toBe(false);
    expect(u3.ok).toBe(false);
    if (!u1.ok) expect(u1.error.code).toBe("UNAUTHENTICATED");
  });

  it("creates profile and grants starter free credits exactly once on first sign-in", async () => {
    const firstSignIn = await requireUser({ sessionUser: USER_A, state });
    expect(firstSignIn.ok).toBe(true);
    if (firstSignIn.ok) {
      expect(firstSignIn.value.profile.starter_credits_granted).toBe(true);
      expect(firstSignIn.value.profile.is_admin).toBe(false);
    }

    const balanceAfterFirst = await getBalance(USER_A.id, { state });
    expect(balanceAfterFirst).toEqual({ ok: true, value: STARTER_FREE_CREDITS });

    // Second sign-in does not duplicate starter credits
    const secondSignIn = await requireUser({ sessionUser: USER_A, state });
    expect(secondSignIn.ok).toBe(true);
    const balanceAfterSecond = await getBalance(USER_A.id, { state });
    expect(balanceAfterSecond).toEqual({ ok: true, value: STARTER_FREE_CREDITS });
  });

  it("blocks wrong-user resource access and non-admin access to admin routes", async () => {
    const ownerCheck = await requireResourceOwner(USER_B_UNVERIFIED.id, {
      sessionUser: USER_A,
      state,
    });
    expect(ownerCheck.ok).toBe(false);
    if (!ownerCheck.ok) expect(ownerCheck.error.code).toBe("FORBIDDEN");

    const nonAdmin = await requireAdmin({ sessionUser: USER_A, state });
    expect(nonAdmin.ok).toBe(false);
    if (!nonAdmin.ok) expect(nonAdmin.error.code).toBe("FORBIDDEN");

    // Promote USER_A via service_role only
    const serviceRepo = new CoreRepository({ role: "service_role" }, state);
    serviceRepo.updateProfile(USER_A.id, { is_admin: true });

    const adminRes = await requireAdmin({ sessionUser: USER_A, state });
    expect(adminRes.ok).toBe(true);
  });

  it("requires a verified account before export", async () => {
    const unverified = await requireVerifiedUser({ sessionUser: USER_B_UNVERIFIED, state });
    expect(unverified.ok).toBe(false);
    if (!unverified.ok) expect(unverified.error.code).toBe("FORBIDDEN");

    const verified = await requireVerifiedUser({ sessionUser: USER_A, state });
    expect(verified.ok).toBe(true);
  });

  it("protects /app/* and /admin/* routes in middleware evaluation", () => {
    expect(
      evaluateRouteProtection({ pathname: "/app/templates", isAuthenticated: false, isAdmin: false }),
    ).toEqual({
      allowed: false,
      redirectTo: "/auth?next=%2Fapp%2Ftemplates",
      status: 401,
    });

    expect(
      evaluateRouteProtection({ pathname: "/admin", isAuthenticated: true, isAdmin: false }),
    ).toEqual({
      allowed: false,
      redirectTo: "/app",
      status: 403,
    });

    expect(
      evaluateRouteProtection({ pathname: "/admin/users", isAuthenticated: true, isAdmin: true }),
    ).toEqual({
      allowed: true,
    });
  });

  it("rate-limits magic link requests and never reveals whether an account exists", async () => {
    const existingRes = await requestEmailMagicLink(
      { email: "existing@solar.ng", ip: "102.89.1.10" },
      {
        sendOtp: async () => {
          // succeeds
        },
      },
    );
    const missingRes = await requestEmailMagicLink(
      { email: "nonexistent@solar.ng", ip: "102.89.1.11" },
      {
        sendOtp: async () => {
          throw new Error("User not found");
        },
      },
    );

    expect(existingRes.ok).toBe(true);
    expect(missingRes.ok).toBe(true);
    if (existingRes.ok && missingRes.ok) {
      expect(existingRes.value.message).toBe(missingRes.value.message);
    }

    // Exceed per-identifier rate limit (5 requests in 5 minutes)
    for (let i = 0; i < 4; i += 1) {
      await requestEmailMagicLink(
        { email: "existing@solar.ng", ip: `102.89.2.${i}` },
        { sendOtp: async () => {} },
      );
    }
    const sixth = await requestEmailMagicLink(
      { email: "existing@solar.ng", ip: "102.89.2.99" },
      { sendOtp: async () => {} },
    );
    expect(sixth.ok).toBe(false);
    if (!sixth.ok) expect(sixth.error.code).toBe("RATE_LIMITED");
  });

  it("signs in with email and password and bootstraps profile + starter credits", async () => {
    const missingPassword = await signInWithPassword({
      email: "chidi@solar.ng",
      password: "",
      ip: "102.89.3.1",
    });
    expect(missingPassword.ok).toBe(false);
    if (!missingPassword.ok) expect(missingPassword.error.code).toBe("VALIDATION_FAILED");

    const invalidCreds = await signInWithPassword(
      { email: "chidi@solar.ng", password: "wrong-password", ip: "102.89.3.2" },
      {
        signIn: async () => ({ user: null, errorMessage: "Invalid login credentials" }),
        state,
      },
    );
    expect(invalidCreds.ok).toBe(false);
    if (!invalidCreds.ok) {
      expect(invalidCreds.error.code).toBe("UNAUTHENTICATED");
      expect(invalidCreds.error.message).toBe("Incorrect email or password.");
    }

    const validLogin = await signInWithPassword(
      { email: "chidi@solar.ng", password: "correct-password", ip: "102.89.3.3" },
      {
        signIn: async () => ({
          user: {
            id: USER_A.id,
            email: USER_A.email,
            email_confirmed_at: "2026-12-10T10:00:00Z",
          },
        }),
        state,
      },
    );
    expect(validLogin.ok).toBe(true);
    const balance = await getBalance(USER_A.id, { state });
    expect(balance).toEqual({ ok: true, value: STARTER_FREE_CREDITS });
  });

  it("signs up with email and password for both immediate-session and confirmation flows", async () => {
    const shortPassword = await signUpWithPassword({
      email: "new@solar.ng",
      password: "123",
      ip: "102.89.4.1",
    });
    expect(shortPassword.ok).toBe(false);
    if (!shortPassword.ok) expect(shortPassword.error.code).toBe("VALIDATION_FAILED");

    const confirmNeeded = await signUpWithPassword(
      { email: "confirm@solar.ng", password: "password123", ip: "102.89.4.2", redirectTo: "/app/create" },
      {
        signUp: async ({ emailRedirectTo }) => {
          expect(emailRedirectTo).toContain("/auth/callback?next=%2Fapp%2Fcreate");
          return {
            user: { id: "33333333-3333-4333-8333-333333333333", email: "confirm@solar.ng" },
            hasSession: false,
          };
        },
        state,
      },
    );
    expect(confirmNeeded.ok).toBe(true);
    if (confirmNeeded.ok) {
      expect(confirmNeeded.value.signedIn).toBe(false);
      expect(confirmNeeded.value.requiresEmailConfirmation).toBe(true);
    }

    const instantSession = await signUpWithPassword(
      { email: "instant@solar.ng", password: "password123", ip: "102.89.4.3" },
      {
        signUp: async () => ({
          user: {
            id: "44444444-4444-4444-8444-444444444444",
            email: "instant@solar.ng",
            email_confirmed_at: "2026-12-10T10:00:00Z",
          },
          hasSession: true,
        }),
        state,
      },
    );
    expect(instantSession.ok).toBe(true);
    if (instantSession.ok) {
      expect(instantSession.value.signedIn).toBe(true);
      expect(instantSession.value.requiresEmailConfirmation).toBe(false);
    }
    const balance = await getBalance("44444444-4444-4444-8444-444444444444", { state });
    expect(balance).toEqual({ ok: true, value: STARTER_FREE_CREDITS });
  });

  it("returns a typed error instead of throwing when signup auth is not configured", async () => {
    const requiredEnv = [
      "NEXT_PUBLIC_APP_URL",
      "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
    ] as const;
    const previousValues = new Map(requiredEnv.map((key) => [key, process.env[key]]));

    try {
      for (const key of requiredEnv) delete process.env[key];

      const result = await signUpWithPassword({
        email: "not-configured@solar.ng",
        password: "password123",
        ip: "102.89.4.4",
      });

      expect(result).toEqual({
        ok: false,
        error: {
          code: "INTERNAL",
          message: "Authentication is not configured. Check your Supabase environment variables and try again.",
        },
      });
    } finally {
      for (const key of requiredEnv) {
        const previous = previousValues.get(key);
        if (previous === undefined) delete process.env[key];
        else process.env[key] = previous;
      }
    }
  });
});
