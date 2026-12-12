# iFlyerAI Project Checklist

**Last audited:** 2026-12-12  
**Repository:** `C:\Dev\iFLyerAI`  
**Purpose:** Single top-to-bottom tracking checklist of everything already implemented (`[x]`) and everything remaining before MVP / public launch (`[ ]`), verified directly against the current codebase and live test/check runs.

---

## Live Quality-Gate Snapshot (Verified 2026-12-12)

| Check / Command | Status | Notes |
| --- | --- | --- |
| `npm run lint` | PASS | ESLint clean |
| `npm run typecheck` | PASS | Next.js TypeScript clean |
| `tsc --noEmit --incremental false -p render-worker/tsconfig.json` | PASS | Worker TypeScript clean |
| `pnpm test` | PASS | 27 files, 124 tests passing |
| `npm run test:ai-eval` | PASS | 1 file, 2 suites passing (50+ safety cases) |
| `npm run test:visual` | PASS | 1 file, 15 tests passing |
| `npm run check:performance` | PASS | Thumbnails ≤ 80 KB, previews ≤ 200 KB, UI avoids raw master PNGs |
| `npm run check:security` | PASS | No server-only secrets in client/app source |
| `pnpm check:design` | PASS | Design tokens, Flexbox-only UI, and catalog allowlist verified |
| `pnpm templates:sync -- --dry-run` | PASS | Validated 15 catalog templates cleanly |
| `pnpm build` | PASS | Next.js production build clean |
| `npm run test:e2e` | NOT RUN | Requires a running server (`playwright.config.ts` has no `webServer` configured) |

> **High-level status:** The frontend UI, template spec/catalog, optimized asset pipeline, structured composition renderer, output validator, Supabase migrations, Supabase runtime adapter, private Storage integration, and email magic-link callback are implemented and locally quality-gated. The next required step is applying the migrations to the linked Supabase project and proving the create → upload → render → save → reload → export path against the real project. See [`docs/SUPABASE_SETUP.md`](SUPABASE_SETUP.md).

---

## 1. Product Governance & Architecture Decisions

- [x] Core documentation created (`README.md`, `docs/PRD.md`, `docs/DESIGN_SYSTEM.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/AI_SPEC.md`, `docs/TEMPLATE_SPEC.md`, `docs/DEPLOYMENT.md`, `docs/LAUNCH_CHECKLIST.md`, `docs/PAID_PILOT_LOG.md`, `docs/DECISIONS.md`)
- [x] Settled architecture decisions recorded in `docs/DECISIONS.md`: **D2** (Satori + `resvg-js`), **D6** (Flexbox-only shadcn components), **D9** (fit-engine text validation)
- [ ] Confirm open founder decisions in `docs/DECISIONS.md`: **D1** (navigation), **D3** (Paystack gateway), **D4** (Phone OTP provider), **D5** (job queue), **D7** (flyer fonts confirmation), **D8** (starter credits & credit pack pricing)
- [ ] Finalize `docs/PRD.md` (currently Draft v0.1 with placeholder owner/contributors and unresolved `[H]`/`[U]` hypotheses)
- [ ] Replace temporary wordmark/SVG logo (`src/components/sharpflyer/logo.tsx` `TODO(temporary-logo)`) with final commissioned vector logo
- [ ] Refresh or archive `docs/PROJECT_AUDIT.md` (dated 2026-12-08; several P1/P2 findings such as structured composition rendering, themes, onboarding redirect, photo uploads, persisted versions, and thumbnails have since been completed)

---

## 2. Bootstrap, Tooling, Schemas & Design System

- [x] Next.js 16 App Router scaffolded with TypeScript `strict`, Tailwind v4, ESLint, and `<html lang="en-NG">`
- [x] Environment validation in `src/lib/env.ts` (`clientEnv` / `serverEnv` split with Zod) and `.env.example`
- [x] Design tokens in `src/app/globals.css`, Inter & Noto Sans font setup, and Light/Dark/System theme system with pre-paint script (`src/app/layout.tsx`, `src/lib/theme.ts`)
- [x] Core shadcn/ui primitives installed and restyled to Flexbox (`src/components/ui/`)
- [x] Dev-only token and UI showcase routes (`/dev/tokens`, `/dev/ui`) gated with `notFound()` in production builds
- [x] Typed `Result<T, E>` (`src/types/result.ts`) and stable `AppError` codes + user-friendly messages (`src/lib/errors.ts`)
- [x] Integer-kobo Naira money helpers (`src/lib/money.ts`) and Nigerian/international E.164 phone helpers (`src/lib/phone.ts`)
- [x] WCAG contrast ratio helper (`src/lib/contrast.ts`) and text utilities (`src/lib/text.ts`)
- [x] Canonical Zod schemas (`TemplateSchema`, `FlyerContentSchema`, `RenderRequestSchema`, `FormatSchema`, `UploadUrlRequestSchema`, `CRITICAL_FIELD_KEYS`)
- [x] Fixed `pnpm check:design` failures in UI components (`brand-profile.tsx`, `export-sheet.tsx`, `flyer-creation-loading.tsx`, `src/lib/export-pdf.ts`) and explicitly allowlisted curated artwork palettes (`src/lib/uploaded-flyer-catalog.ts`)
- [x] Fixed CI workflow in `.github/workflows/ci.yml` (removed obsolete `templates:validate`, added `render-worker` typecheck, `test:ai-eval`, and `templates:sync --dry-run`)
- [ ] Standardize on a single package lockfile (both `pnpm-lock.yaml` and `package-lock.json` are currently committed)
- [ ] Consolidate or remove unused legacy `src/components/sharpflyer/flyer-editor.tsx` to prevent UI drift from `flyer-result-page.tsx`

---

## 3. Template Catalog, Assets & Canonical Render Engine

- [x] Full `docs/TEMPLATE_SPEC.md` written (schema, layout archetypes, typography, safe areas, contrast, multi-image layout, validation rules, asset budgets, UI image-fit policy)
- [x] 16 catalog templates registered in `src/lib/uploaded-flyer-catalog.ts` with 4 layout archetypes, structured regions across all 5 formats (`ig_post`, `status`, `story`, `fb_post`, `a4`), curated palettes, fields, and license metadata
- [x] Immutable template versioning & deterministic `definitionHash` check in `CoreRepository.upsertTemplate` plus legacy template ID alias support
- [x] Tiered WebP asset generation pipeline (`npm run assets:thumbs`): `public/flyers-thumbs/` (480×600, ≤ 80 KB) and `public/flyers-previews/` (≤ 200 KB); `npm run check:performance` passes
- [x] Deterministic fontkit text-fit engine (`render-worker/src/engine/fit.ts`) using bundled `@fontsource/inter` and `@fontsource/noto-sans` (`latin` + `latin-ext` for `₦` and Yoruba diacritics; no runtime network font fetching)
- [x] Structured flyer composition pipeline (`render-worker/src/engine/layout.ts`, `compose.ts`, `render.ts`) composing headline, body, price, old price, phone, business name, address, brand colors, transparent logo, and 1–4+ uploaded product images at 1× and 2× PNG/JPG
- [x] Release-gate output validator (`render-worker/src/validate/output.ts`) blocking export on critical-text mismatch, missing required fields, text/safe-area overflow, or stretched images, and warning on low contrast or low image resolution
- [x] Isolated `render-worker` HTTP service (`POST /render` with shared-secret auth and 16 MB max body limit, `GET /health`), `RenderClient` (`HttpRenderClient` + `LocalRenderClient`), and `render-worker/Dockerfile`
- [x] Visual render test suite (`tests/visual/render-visual.test.ts` — 15/15 passing) and worker unit tests (`tests/unit/render-worker.test.ts` — 5/5 passing)
- [x] Added explicit request timeout (`AbortSignal.timeout`) and controlled single retry on transient `502`/`503`/`504` responses (no retry on timeout) in `HttpRenderClient` (`src/server/render/client.ts`)
- [ ] Add a compiled JS production build step for `render-worker` if moving off `tsx` (`render-worker/Dockerfile` now sets `NODE_OPTIONS="--max-old-space-size=512"` and a `/health` `HEALTHCHECK`, retaining `tsx` for `@/` path-alias resolution)
- [ ] Expand visual regression suite from 3 templates × 5 formats to all 16 templates with snapshot/pixel regression assertions and human visual sign-off across short/normal/long/extreme content fixtures
- [ ] Verify commercial licensing and expand template catalog as needed (target 15–25+ vetted templates focused on solar/inverter and target Nigerian SME categories)

---

## 4. Database Persistence, Supabase & Object Storage (P0 Launch Blocker)

- [x] 9 additive Supabase SQL migrations designed with constraints, indexes, triggers, and RLS policies (`core_schema`, `credit_ledger`, `storage_buckets`, `billing`, `ai_requests`, `analytics_audit_render`, `ai_design_requests`, `preview_versions`, `favorite_flyers`)
- [x] File upload validation pipeline (`src/server/storage/validate-file.ts`): MIME & magic-byte checks, Sharp real dimension checks, SVG sanitization, SHA-256 content hashing, 5 MB logo / 10 MB photo caps, and signed URL token generation
- [x] In-memory `CoreRepository` and `StorageServiceState` mirroring RLS contracts for isolated automated tests
- [x] Install `@supabase/supabase-js` and `@supabase/ssr` (runtime dependencies are in `package.json`)
- [x] Build a real Supabase/Postgres repository adapter and switch the main flyer/account/template/credit runtime paths to durable Postgres persistence in non-test environments (keep the in-memory adapter for tests)
- [x] Connect the main upload, confirmation, signed-download, and rendered-asset paths to private Supabase Storage buckets (`uploads`, `renders`)
- [x] Completed upload route hardening (`src/app/api/storage/upload/[uploadId]/route.ts`, `src/server/http/read-bounded-body.ts`): per-user/IP rate limiting plus streamed byte-ceiling enforcement even when `Content-Length` is missing or spoofed
- [x] Removed production fallback signing secret (`"local-dev-signing-secret"`) from `src/server/storage/index.ts` when `NODE_ENV === "production"`
- [x] Added idempotent template catalog sync command (`pnpm templates:sync`, `scripts/sync-templates.ts`) and documented it in `supabase/seed.sql` and `docs/SUPABASE_SETUP.md`; applying migrations and running live Postgres/RLS integration tests against the remote project still require linked Supabase credentials
- [ ] Implement a scheduled, idempotent background job (cron/worker + audit logs) to clean up orphaned uploads and soft-deleted render files

---

## 5. Authentication & Account Security (P0 Launch Blocker)

- [x] Public sign-in page (`/auth`) with local-only redirect validation
- [x] Server-side auth guards (`requireUser`, `requireVerifiedUser`, `requireAdmin`, `requireResourceOwner`) and Next.js middleware guarding `/app/*` and `/admin/*`
- [x] Uniform anti-enumeration response for email magic-link requests and per-identifier/per-IP rate-limiter helper (`src/server/auth/rate-limit.ts`)
- [x] Automatic one-time idempotent starter credit grant and profile bootstrap on first sign-in (`ensureUserBootstrapped`)
- [x] Replace the production sign-in path with Supabase Auth email magic links; the old HMAC-cookie path remains only as an explicit test fallback
- [x] Complete the email magic-link verification callback route (`/auth/callback`)
- [ ] Complete Google OAuth state, callback, identity verification, and account-linking flow if Google sign-in remains in scope
- [x] Removed production fallback session secret (`"local-dev-session-secret"`) from `src/server/auth/index.ts` when `NODE_ENV === "production"` (Supabase Auth handles production session expiry, refresh, and revocation)
- [x] Extracted real client IP headers (`x-forwarded-for` / `x-real-ip`) in auth server actions (`src/app/actions/flyers.ts`); moving `src/server/auth/rate-limit.ts` from process-local memory to durable/distributed storage remains for multi-instance production
- [x] Added HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) in `next.config.ts`; add CSP and HSTS once production domains are finalized
- [ ] Implement Phone OTP sign-in behind a provider interface once Decision D4 is settled
- [x] Fixed `deleteAccount` (`src/server/account/index.ts`, `deleteUserWorkspaceData`, `zeroCreditsForAccountDeletion`) to delete mutable workspace data/storage and anonymize profile identity while preserving append-only financial records (`credit_ledger`, `payments`) and zeroing credits via an `'adjustment'` ledger entry

---

## 6. Core Product UI & User Flows

- [x] Authenticated `AppShell` with mobile top bar + 5-tab bottom nav (`Home`, `Templates`, `Create`, `My flyers`, `Account`), desktop 248px sidebar, credit badge, and auto-save status indicator
- [x] Template gallery (`/app/templates`) and detail page (`/app/templates/[templateId]`) with search, category filter chips, lazy-loaded WebP thumbnails, and "Use this design" draft creation
- [x] Flyer creation page (`/app/create`) with template inspiration picker modal, Brand Kit toggle, description input, real photo uploads wired into `productImageAssetIds`, and creation loading modal
- [x] Flyer result/editor page (`/app/create/[draftId]`) with debounced draft auto-save + offline `localStorage` recovery, persisted preview version history (`V1`, `V2`, …), quick refinement chips + server-owned revision pipeline, promotion/brand/photo editing, template switching, zoom controls, and validation warnings
- [x] 3-step Export modal (`ExportSheet`) with PNG/JPG, Standard/High-res toggle, credit balance summary, free re-download of identical versions, Web Share API / Save to device, and PDF export helper
- [x] My Flyers library (`/app/flyers`) with search/filter/sort, preview dialog, inline rename, duplicate, named delete confirmation, share, download, and account-level favorites
- [x] Returning-user Home dashboard (`/app`) with recent flyers, favorites, and quick actions
- [x] Brand profile page (`/app/brand`) with logo upload, brand colors, E.164 phone/address/website/Instagram validation, and prefill into new drafts
- [x] Onboarding flow (`/app/onboarding`) with skippable steps and enforced first-run redirect in `AppShell` when `onboarding_state === "not_started"`
- [x] Account settings page (`/app/settings`) with Light/Dark/System theme toggle persisted to profile, sign out, and delete account confirmation
- [ ] Replace demo fallback values (default placeholder headline/price/phone) in server draft creation once real user/AI structured extraction is finalized
- [ ] Re-verify all UI flows against the linked real Postgres and Supabase Storage project (draft reload across restarts, cross-device favorites & versions, offline recovery, back-navigation, slow-network upload/preview/export)

---

## 7. Credits, Billing & Payments (P0 Launch Blocker)

- [x] Single pricing configuration source (`src/config/pricing.ts`) with integer-kobo amounts clearly labelled as proposals `[H]`
- [x] Append-only credit ledger domain service (`getBalance`, `consumeCredit`, `refundCredit`, `grantCredits`) with idempotency and concurrency unit/integration tests
- [x] Credit badge, Credit sheet, low-credit / out-of-credits UI states, and Billing page (`/app/billing`) with plan selector, packs, and billing history
- [x] `PaymentProvider` interface + `PaystackProvider` sandbox adapter (`src/server/billing/provider.ts`) and timing-safe Paystack webhook signature verification (both timestamped `t=,v1=` and legacy HMAC-SHA512)
- [x] Payment status polling endpoint (`GET /api/payments/[reference]`) and webhook handler (`POST /api/webhooks/payments`) verifying transactions server-side with event idempotency
- [x] Fixed export failure-path transaction gap in `src/server/flyers/index.ts` (`exportFlyer`): signed download URL generation runs before linking the export asset so signing failures refund credits cleanly
- [x] Wired `src/server/billing/index.ts` through `getRuntimeRepository` and `confirm_payment_and_grant` SQL RPC for atomic payment confirmation, credit grant, and subscription webhook updates in production; multi-process concurrency verification against live Postgres remains
- [ ] Run end-to-end Paystack sandbox contract tests (checkout initialization, bank-transfer pending polling, duplicate/out-of-order/forged webhooks, failed renewal grace period, cancellation, and reconciliation)
- [ ] Add guarded live-key support in `PaystackProvider` (currently hard-restricted to `sk_test_`) only after launch blockers and legal/support checks are cleared
- [ ] Implement scheduled idempotent monthly credit reset job for active subscriptions

---

## 8. AI Features & Post-MVP Mode B

- [x] Provider-agnostic AI service layer (`src/server/ai/`: `LLMProvider`, `ImageProvider`, `BackgroundRemovalProvider`, schemas, limits, cost tracker, fallbacks)
- [x] Versioned prompts (`copy.v1.ts`, `design.v1.ts`, `revision.v1.ts`), strict Zod schemas (`CopySuggestionsSchema`, `DesignSpecSchema`), post-filters stripping invented claims/contact details, arbitrary-markup rejection, 8s timeout, retry-on-invalid-output, and per-user/IP/flyer limits
- [x] Single server-owned flyer revision pipeline (`src/server/flyers/revisions.ts`) supporting validated deterministic quick-refinements (`Bigger headline`, `Darker Background`, `More minimal`) plus LLM revision delegation when configured
- [x] Constrained Mode B prompt-to-design route (`/app/create/ai`) that resolves to approved templates and canonical rendering without touching critical text
- [x] AI copy-safety evaluation suite (`tests/ai-eval/copy-safety.test.ts`, 50+ normal, adversarial, ambiguous, and Pidgin inputs) passing
- [ ] Choose and approve production AI providers (LLM, Background Removal, optional Image) and record current provider pricing + `pricing_checked_at` date
- [ ] Implement real provider adapters in `src/server/ai/providers/index.ts` (currently all 3 default providers return `AI_UNAVAILABLE`)
- [ ] Configure server-only AI API keys (`LLM_API_KEY`, `BG_REMOVAL_API_KEY`, `IMAGE_API_KEY`) and run live sandbox contract, latency, fallback, and cost-per-export tests
- [ ] Confirm Copy Suggestions ("Suggest headlines") and Background Removal UI affordances are wired cleanly into the active result/editor page (`flyer-result-page.tsx`) once providers are live

---

## 9. Public Site, SEO & Legal Readiness

- [x] Public landing page (`/`), Pricing page (`/pricing` backed by `src/config/pricing.ts`), Auth page (`/auth`), public header, template strip, and real-flyer showcase
- [x] Draft legal and contact pages (`/terms`, `/privacy`, `/contact`) in 680px document layout
- [x] SEO metadata, `src/app/manifest.ts`, `favicon.svg`, `apple-icon.svg`, `og-image.svg`, and PWA icons (`icon-192.svg`, `icon-512.svg`)
- [ ] Have a qualified advisor review and approve `/terms`, `/privacy` (including retention and refund policy), and remove draft disclaimers before accepting payments
- [ ] Configure and publish a real support email/channel and response expectations on `/contact`
- [ ] Add raster PNG versions of Open Graph (`1200×630`) and maskable PWA icons (`192×192`, `512×512`) so WhatsApp, Facebook, X, and Android/iOS render link previews and install icons reliably (currently SVG only)

---

## 10. Analytics, Observability & Admin Operations

- [x] Privacy-minimal analytics `track()` helper (`src/server/analytics`) with sensitive-key stripping and `POST /api/analytics` endpoint
- [x] Correlation IDs, render-job observation helper (`src/server/observability`), and alert rule evaluation (`src/server/observability/alerts.ts`)
- [x] Admin dashboard (`/admin`) guarded by `requireAdmin()` displaying summary KPIs, template publish/unpublish controls (writing to `audit_logs`), and active alerts
- [x] Bounded LRU cache (`MAX_PREVIEW_CACHE_ENTRIES = 60`) in `src/app/api/templates/[templateId]/preview/route.ts`
- [x] Wired analytics, admin summaries, AI request/cost logs, and observability alert evaluations (`src/server/analytics/index.ts`, `src/server/admin/index.ts`, `src/server/ai/index.ts`, `src/server/ai/design.ts`, `src/server/observability/alerts.ts`) to `getRuntimeRepository` (Supabase in production, in-memory state in tests)
- [ ] Wire external error tracking (`ERROR_TRACKER_DSN`) in both Next.js (`captureServerError`) and `render-worker` (currently logs to `console.error` only)
- [ ] Wire real alert delivery (email/Slack/webhook) and scheduled evaluation for render failure rate, webhook failures, and AI cost ceilings
- [x] Added streamed 8 KB request body-size cap and per-user rate-limit controls to `POST /api/analytics` (`src/app/api/analytics/route.ts`)

---

## 11. Testing, Hardening, Accessibility & Production Launch

- [x] Unit & integration suite passing (26 files, 116 tests)
- [x] AI copy-safety evaluation suite passing (2 suites, 50+ cases)
- [x] Visual render test suite passing (15 tests)
- [x] Static quality checks passing: `lint`, `typecheck`, `worker-typecheck`, `check:performance`, `check:security`
- [x] Initial Playwright E2E spec created (`tests/e2e/phase4-m1.spec.ts`)
- [ ] Configure Playwright `webServer` (or CI preview target) and get `npm run test:e2e` passing in CI across mobile (`360px`) and desktop viewports; expand E2E coverage to photo upload, onboarding, billing sandbox, and reload persistence
- [ ] Add live Supabase/RLS integration tests, real file-upload API route tests, and multi-process credit concurrency tests
- [ ] Complete full security audit after real auth & persistence are connected (cross-account access on every table/route, forged webhooks, malicious uploads, rate limits, cookie/header defaults, dependency vulnerability audit)
- [ ] Complete real-device & slow-network QA (mid-range Android at `360px` on throttled 4G; confirm exported PNG/JPG files open cleanly on Android, iOS, and desktop)
- [ ] Complete accessibility QA (keyboard-only core journey, iOS VoiceOver & Android TalkBack, focus order, 200% zoom, reduced motion, contrast checks in light and dark mode)
- [ ] Provision production infrastructure: Next.js host with preview deploys, private `render-worker` container, production Supabase project with CI migrations + daily backups + verified restore test, and public HTTPS Paystack webhook
- [ ] Run paid pilot / validation sprint and log anonymized outcomes in `docs/PAID_PILOT_LOG.md`

---

## 12. Explicitly Deferred Post-MVP Scope

- [ ] Team seats / multi-user workspaces
- [ ] Shared organization brand kits
- [ ] Social media scheduling / direct publishing
- [ ] Native mobile app packaging
