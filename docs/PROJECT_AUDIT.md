# iFlyerAI Repository Audit

**Audit date:** 2026-12-08  
**Repository:** `C:\Dev\iFLyerAI`  
**Audit type:** Repository-wide implementation, architecture, security, quality, and launch-readiness audit

## 1. Executive summary

iFlyerAI is a substantial product prototype with a working Next.js application shell, authenticated-looking flyer creation flows, a template catalog, an editor/result experience, billing and credit abstractions, a render-worker service, Supabase migrations, and a meaningful automated test suite.

The codebase is not yet production-ready. The most important distinction is between the **designed backend** and the **runtime backend currently used by the application**:

- The Supabase schema, row-level security policies, storage policies, credit functions, billing tables, AI request tables, audit tables, and render-job tables have been designed and migrated.
- The application services currently use process-local in-memory Maps and arrays as their data store. The database and object storage are therefore not the source of truth at runtime.
- The render worker currently resizes the uploaded artwork; it does not yet compose personalized text, business data, logo, colors, or structured flyer content into the output.
- AI design/revision infrastructure exists, but the default providers intentionally return an unavailable result. The result-page prompt interaction currently uses a local mock preview path.
- Authentication is a development HMAC-cookie flow rather than a completed Supabase Auth/magic-link/Google OAuth flow.

The project is therefore best classified as a **well-tested vertical-slice prototype with production-oriented contracts**, not as a finished SaaS backend.

### Launch verdict

Do not launch this version with real users, real payments, or a promise that generated flyers are personalized. The P0 blockers are persistence, production authentication, real rendering, transactional correctness, and provider/payment readiness.

The current frontend can continue to be refined in parallel, but backend foundations should be addressed before investing heavily in visual polish. Otherwise, the UI will continue to describe capabilities that the runtime cannot reliably deliver.

## 2. Audit scope and method

The audit covered:

- Next.js routes, layouts, server actions, API routes, and client components.
- Flyer creation, template selection, editing, versions, export, library, onboarding, brand profile, settings, and billing flows.
- Server modules for auth, database access, storage, flyers, templates, rendering, AI, credits, billing, analytics, observability, and admin views.
- The separate `render-worker` service and Dockerfile.
- Supabase migrations, seed data, environment configuration, and deployment documentation.
- Unit, integration, visual, AI-evaluation, security, design, performance, typecheck, lint, and production build commands.
- Existing documentation, including the PRD, implementation plan, AI specification, deployment runbook, launch checklist, and phase completion reports.

The audit was performed against the current working tree. Existing working-tree changes were preserved. The report does not claim that production infrastructure, real Supabase services, live Paystack, or a production AI provider were exercised.

## 3. Status legend

| Status | Meaning |
| --- | --- |
| Done | Implemented and supported by code/tests at the current prototype level. |
| Partial | Some real implementation exists, but important paths or production integration are missing. |
| Prototype | The UI or contract exists, but the underlying production behavior is simulated, local, or incomplete. |
| Blocked | The intended feature cannot be considered available because a required dependency or verification step is missing. |
| Not started | No meaningful implementation was found in the repository. |

## 4. High-level scorecard

| Area | Current status | Audit conclusion |
| --- | --- | --- |
| Application shell and routing | Done | Routes build successfully and the main product areas are present. |
| Flyer creation UI | Partial | The flow works as a prototype, but uploaded photos and structured user content are not fully connected to generation. |
| Result/editor UI | Partial | Good interaction state coverage, but prompt refinement and persistence are not production-backed. |
| Template catalog | Partial | Catalog and aliases exist, but metadata/regions are generic and template specifications are incomplete. |
| Actual flyer rendering | Blocked | Worker output is currently a resized uploaded image rather than a composed personalized flyer. |
| AI design/revision layer | Partial | Strong schemas and safety boundaries; default provider is unavailable and result-page refinement is mocked. |
| Authentication | Prototype | Custom development session cookie; no completed magic-link or Google callback flow. |
| Database persistence | Blocked | Supabase migrations exist, but runtime repositories use process memory. |
| Upload/object storage | Partial | Validation and signed URL concepts are good; bytes are stored in process memory. |
| Credits and billing | Partial | Good ledger/provider abstractions and tests; runtime is not durable and live payment readiness is absent. |
| Analytics/observability | Prototype | Events and alert calculations exist, but storage and alert delivery are local/in-memory. |
| Security controls | Partial | Several good controls exist, but custom auth, runtime persistence bypass, worker hardening, and transaction gaps remain. |
| Automated tests | Partial | 107 unit/integration tests pass; browser/visual/AI suites need environment fixes and broader coverage. |
| Performance/assets | Blocked | Performance gate fails because public raster assets are far above the 80 KB target. |
| Design-system compliance | Partial | UI is mostly tokenized, but the design checker currently fails on existing and newly introduced patterns. |
| Production deployment | Not ready | Runbook exists, but no verified production infrastructure or release pipeline was found. |
| Legal/support readiness | Not ready | Terms and privacy are explicitly drafts; support contact is not confirmed. |

## 5. Verified quality gates

The following commands were run during this audit:

| Command | Result | Meaning |
| --- | --- | --- |
| `npm.cmd run lint` | Passed | ESLint completed successfully. |
| `npm.cmd run typecheck` | Passed | The Next.js TypeScript project typechecks. |
| `npm.cmd run test` | Passed: 26 files, 107 tests | Unit and integration suite is green. |
| `npm.cmd run build` | Passed | Production Next build completed and all listed routes compiled. |
| `npm.cmd run check:security` | Passed | Server-only secret names were not found in app/component source. |
| `npm.cmd run check:design` | Failed | Forbidden design tokens/raw colors were found in several files. |
| `npm.cmd run check:performance` | Failed | Public raster assets exceed the configured 80 KB threshold. |
| `npm.cmd run test:ai-eval` | Blocked by environment | Windows `EPERM` while Vitest tried to write `node_modules/.vite-temp`. |
| `npm.cmd run test:visual` | Blocked by environment | Same Windows `EPERM` in the Vitest/Vite temp directory. |
| Normal `render-worker` typecheck | Blocked by environment | TypeScript tried to update a tracked `tsconfig.tsbuildinfo`. |
| `tsc --noEmit --incremental false -p render-worker/tsconfig.json` | Passed | Worker source typechecks when it does not write the incremental file. |
| Playwright E2E | Not run | The configured test expects a running app and does not define an automatic web server. |

The environment-related failures should be fixed in CI and local tooling, but they should not be confused with passing feature verification. The visual, AI-evaluation, and browser paths still need a clean run.

## 6. Architecture and runtime model

### What is implemented

The repository has a sensible high-level separation:

- Next.js App Router for web UI, server actions, and API routes.
- `src/components/sharpflyer` for product UI.
- `src/server` for server-side business services.
- `src/schemas` for shared validation.
- `render-worker` for isolated rendering.
- Supabase migrations for the intended persistent schema and RLS model.
- Tests split into unit, integration, E2E, visual, and AI evaluation folders.

The `package.json` scripts make the expected checks discoverable: lint, typecheck, tests, build, AI evaluation, visual regression, design, performance, and security checks.

### Critical runtime mismatch

`src/server/db/client.ts` defines a `CoreDataStoreState` containing Maps and arrays for profiles, flyers, assets, payments, subscriptions, credit ledger entries, render jobs, analytics, and related records. A global process-local state is returned by `getDefaultCoreDataStoreState()`.

`callSupabaseRpc()` exists in the same module, but the service paths audited do not use it as the normal persistence path. In practice, application state is lost on process restart and can diverge between server instances.

The same issue exists in `src/server/storage/index.ts`, where pending uploads and stored objects are held in process-local Maps. This means the current app does not reliably retain:

- Accounts and profiles.
- Flyer drafts and versions.
- Uploaded photos and logos.
- Brand kits.
- Credit balances and ledger history.
- Payments and webhook idempotency records.
- Render jobs and exports.
- Analytics and audit events.

The Supabase migrations are valuable design work, but they do not make the runtime persistent until repositories and services are connected to Supabase/Postgres and Storage.

## 7. Frontend and product-flow audit

### 7.1 Public and authenticated routes — Done/Partial

The build includes the main route families:

- Public: home, pricing, auth, contact, privacy, terms, manifest.
- App: dashboard, create, create by draft, AI create, flyers, templates, template detail, brand, billing, settings, onboarding.
- Admin and development: admin, UI token view, development token routes.
- API: analytics, payment status, payment webhook, storage upload/download, template preview.

The route surface is broad enough for the planned MVP. The gap is not route existence; it is that several routes terminate in prototype services.

### 7.2 Flyer creation — Partial

`src/components/sharpflyer/create-flyer-page.tsx` provides:

- Template inspiration selection.
- Flyer description input with a 500-character limit.
- Brand Kit toggle.
- Local photo selection and preview.
- Loading/opening-editor state handling.

The primary problem is that selected photos are previewed locally but are not uploaded or passed to `createDesignAction`. The server-side draft creation path accepts the template, Brand Kit preference, and description, but does not use the selected photos to build the draft.

This creates a misleading affordance: users can select images and see them in the UI, but the generated flyer does not necessarily receive those assets.

The server also uses fallback content such as a default headline, price, phone number, body, and address. These are useful for a demo, but must be replaced by real user-entered or AI-derived structured content before launch.

### 7.3 Result/editor page — Partial

The result page has a strong collection of UX states:

- Refinement prompt input.
- Prompt suggestion chips.
- Promotion text editing.
- Photo upload/add behavior.
- Template switching.
- Brand Kit toggle.
- Version display and dirty state.
- Loading and error states.
- Export entry point.

The current limitations are architectural:

1. The natural-language prompt path uses `MOCK_REFINEMENT_PREVIEW_URL` in `src/components/sharpflyer/flyer-result-page.tsx` and creates a local V2 preview after a delay. It does not send a real revision request to a provider and canonical renderer.
2. Versions are primarily local React state in the result-page experience. They are not a durable version history until the database-backed flyer/version services are connected.
3. The ordinary render path cannot personalize the output because the worker currently resizes source artwork rather than composing structured content.

The result-page UX should remain, but its actions must eventually call a single server-owned revision pipeline:

`prompt -> validated revision -> structured flyer content -> canonical renderer -> persisted flyer version -> signed preview URL`.

### 7.4 My Flyers/library — Partial

The library supports listing, search/filter/sort, preview, rename, delete, duplicate, share, download, and continue/edit actions. The recent icon-only action treatment is appropriate for the compact card layout, with tooltips for discoverability.

Favorites in the returning-user home experience use local storage, so favorites are device-local rather than account-level. This should be made explicit or persisted server-side.

### 7.5 Onboarding — Partial

An onboarding page exists, and the app layout computes `needsOnboarding`. However, `AppShell` does not appear to use that value to redirect, gate, or show an onboarding prompt. A new user can therefore enter the app without a reliable first-run handoff.

The onboarding data also needs to be connected to the real profile/brand-kit persistence layer before it can power generation.

### 7.6 Theme/settings — Partial

The code contains light/dark theme tokens, and server-side settings logic recognizes light, dark, and system values. The root theme script currently forces light mode and removes dark mode before painting. The settings UI exposes only the light choice.

This means the documented theme capability is not actually available to users. The implementation should preserve system preference, allow light/dark/system selection, and avoid a flash caused by contradictory server/client theme decisions.

## 8. Templates, assets, and rendering

### 8.1 Template catalog — Partial

`src/lib/uploaded-flyer-catalog.ts` provides an uploaded-artwork catalog, legacy aliases, format sizes, and public image paths. This gives the UI real template cards and supports the existing gallery flow.

The catalog metadata is currently generic:

- Template regions are empty objects.
- Most entries use one default palette.
- Content fields are shared rather than template-specific.
- License/source metadata is generic.
- Template versioning is shallow.

`docs/TEMPLATE_SPEC.md` is still a very small stub, so the intended region schema, safe areas, typography, overflow behavior, and critical-text requirements are not documented sufficiently.

Several public PNGs are very large, which affects page load, memory, and mobile performance. The performance gate reports all listed public raster assets above the 80 KB threshold, with some assets reaching multiple megabytes.

### 8.2 Render worker — Blocked for product promise

`render-worker/src/engine/render.ts` validates the request and loads the selected uploaded asset, then uses Sharp to resize it to the requested dimensions with a cover fit.

The worker does not currently compose:

- Headline or promotion text.
- Price or offer values.
- Phone/contact information.
- Business name or address.
- Logo.
- Brand colors.
- Structured body copy.
- Multiple uploaded product images.
- Template regions, typography, or safe-area rules.

The fitting and output-validation modules exist, but the main render path does not appear to invoke the complete layout/fit/critical-text validation pipeline. `minFontSizeUsed` is effectively not measuring a real composed layout.

This is the largest product gap. The current output is a resized image, not a generated personalized flyer. The renderer should be treated as the main P0 engineering workstream.

### 8.3 Image fitting and thumbnail issue

The image-fitting behavior needs to be made explicit per surface. Card thumbnails should use a fixed aspect-ratio container with a controlled `object-fit`/crop policy, while full previews should preserve the selected format. The reported thumbnail mismatch is consistent with a source image and display box having different aspect ratios without a deliberate crop/contain decision.

Acceptance criteria should specify whether each surface uses:

- `cover` for visually full cards with intentional crop.
- `contain` for artwork that must never be cropped.
- A generated thumbnail with a fixed aspect ratio and focal point.

## 9. AI implementation audit

### What is implemented

The AI layer has more structure than the current UI may suggest:

- Zod schemas for design specs, prompts, revisions, and provider outputs.
- Approved fonts, archetypes, palettes, and field references.
- Prompt-version identifiers.
- Safety filtering and arbitrary-markup rejection.
- Retry-on-invalid-output behavior.
- Request limits and timeout handling.
- Request audit records.
- Typed unavailable/error results.
- Integration tests for invalid output retry, safe revision, render delegation, and markup rejection.

The `/app/create/ai` path is a constrained alternative creation flow and does not blindly insert arbitrary HTML/CSS/SVG into a flyer. This is a good security and product decision.

### What remains

`src/server/ai/providers/index.ts` contains unavailable provider implementations for language, image, and background-removal operations. No production provider is configured by default.

The result page’s prompt action is also not connected to the AI service. It currently uses a mock preview image and local state. This creates two different AI experiences that should eventually converge on the same server pipeline.

Required work:

1. Choose and approve a provider.
2. Add a provider adapter behind the existing interfaces.
3. Configure server-only credentials and usage limits.
4. Implement the result-page revision action through `src/app/actions/ai.ts` or a dedicated server action.
5. Resolve revisions into structured content, never arbitrary markup.
6. Render and validate the result with the canonical worker.
7. Persist prompt/revision/request metadata and cost.
8. Add provider sandbox contract tests and failure/refund tests.

## 10. Authentication and account security

### What is implemented

- Server-side route guards and `requireUser` helpers.
- HMAC-signed session token encoding/decoding.
- Cookie-based session storage.
- Local redirect validation.
- A public auth page.
- Security checks that keep server-only secret names out of client/app source.

### Critical gaps

`src/server/auth/index.ts` implements a custom development token. The session secret can fall back to `local-dev-session-secret` if the expected secret is unavailable. The token does not provide a complete expiry/rotation/revocation model.

`signInAction` accepts a valid-looking email, requests a magic link on a best-effort basis, then immediately constructs a deterministic user identity and marks it verified. That is not a real email verification flow. No completed magic-link callback was found.

Google sign-in URL generation exists, but the full OAuth state, callback, identity verification, and account linking flow is not complete.

For production, use Supabase Auth or another complete identity provider as the source of truth. Do not treat an email address entered into a form as verified.

## 11. Database, RLS, and persistence audit

### Migration coverage — Good design, unconnected runtime

The migrations cover the intended domain well:

- Core profiles, templates, assets, brand profiles, flyers, and versions.
- Append-only credit ledger and credit functions.
- Private upload/render storage buckets and owner policies.
- Payments, subscriptions, webhook events, and payment functions.
- AI request tracking.
- Analytics, audit logs, and render jobs.
- Design-request kind extensions.

RLS and service-only write patterns are present for sensitive records. This is a strong foundation.

### Runtime gaps

The server services still use in-memory repository state. Consequently, RLS policies do not protect the actual normal runtime path because normal requests do not query the database.

The seed file is only a placeholder, and the audit did not execute the migrations against a real local Supabase instance. Migration tests that inspect SQL or fake repository behavior are useful but not sufficient to prove live database correctness.

Required database work:

- Implement a real Supabase/Postgres repository adapter.
- Make service methods use it by default in deployed environments.
- Keep the in-memory adapter only for isolated tests.
- Add local Supabase integration tests that apply migrations and exercise RLS.
- Add transaction tests for export, credits, refunds, payment confirmation, and version creation.
- Add deployment checks that migrations are applied before web traffic is enabled.

## 12. Uploads and object storage

### Implemented controls

The storage service includes several good controls:

- MIME and magic-byte checks.
- SVG sanitization.
- Image metadata validation through Sharp.
- File size and dimension limits.
- Content hashing.
- Owner checks.
- HMAC-protected signed URLs.
- Private-bucket migration policies.

### Remaining work

Uploaded bytes are held in process memory rather than Supabase Storage. This is not suitable for production and makes uploads disappear on restart.

The upload route reads request bodies into memory and needs explicit request-size enforcement independent of the declared upload metadata. Oversized or malicious requests should be rejected before they can consume excessive memory.

Orphan cleanup is represented as a function, but no reliable scheduler/cron execution path was found. Cleanup needs idempotent jobs, audit records, retry behavior, and observability.

## 13. Credits, billing, and export

### What is implemented

- Credit ledger model with append-only intent.
- Idempotency concepts for credit operations.
- In-memory locks for the prototype.
- Paystack adapter and signature verification.
- Legacy and timestamped webhook signature handling.
- Payment and subscription domain services.
- Webhook event idempotency model.
- Export flow with credit consumption and refund attempts on several failure paths.
- API route for payment status and webhook ingestion.

### Production gaps

The runtime billing state is still in memory, so payment and webhook idempotency cannot survive a restart or scale-out. Only test/sandbox Paystack keys are accepted by the current adapter. Live credentials and a live-provider verification pass are not ready.

There is also a transaction gap in the export failure path: after storing/attaching a rendered asset, a failure while creating its signed download URL can return without the same cleanup/refund guarantees as earlier failures. This should be handled by one transaction-like orchestration path with explicit compensation.

`deleteAccount` filters credit ledger data in the in-memory implementation. That conflicts with the append-only ledger model and with the database migration’s retention/restriction intent. Account deletion should anonymize or tombstone user identity while preserving financial/audit records according to the final legal policy.

Before enabling real payments, verify:

- Live Paystack keys and webhook URL.
- Event signature and replay behavior.
- Idempotent retries.
- Credit consumption/refund under concurrency.
- Subscription renewal and cancellation.
- Failed payment behavior.
- Reconciliation between provider transactions and local records.
- Terms, privacy, refund policy, and support contact.

## 14. Analytics, observability, and admin

### Implemented

- Analytics event names and server endpoint.
- Sensitive-property sanitization patterns.
- Tracking for flyer creation, preview, export, share, and failures.
- Render job and error logging abstractions.
- Admin calculations for render failures, webhook failures, and AI cost alerts.

### Remaining

Analytics, observability, and alerts are process-local. No durable event sink, external error tracker integration, alert delivery, or scheduled alert evaluation was verified. The environment includes an error-tracker variable, but the application does not appear to complete that integration.

The admin view should not be considered an operational dashboard until its data comes from durable records and alert thresholds are configured from measured production volume and current provider pricing.

## 15. Security audit

### Positive controls

- Security bundle check passes.
- Server-only secret naming is kept out of client source.
- Webhook verification includes timing-safe comparison and timestamp handling.
- Storage paths use ownership checks and signed URLs.
- AI schemas reject arbitrary markup and unknown unsafe structures.
- SQL migrations include RLS and service-only patterns for sensitive tables.
- Redirect handling constrains destinations to local paths.

### Priority risks

1. Development auth can mark arbitrary submitted emails as verified.
2. A fallback session secret is unsafe if deployed accidentally.
3. In-memory persistence bypasses the intended database/RLS authority.
4. The render worker reads request bodies without a strong body-size limit and relies on a shared secret rather than a broader service-to-service hardening strategy.
5. The template preview route contains a module-level unbounded cache, which can grow with requests.
6. Analytics and upload endpoints need explicit body-size and rate-limit controls.
7. The financial ledger/account-deletion behavior needs a durable retention policy.

Security should be re-audited after the Supabase adapter and production auth are connected.

## 16. Testing and verification gaps

### Current strength

The passing suite covers a wide range of pure and service-level behavior: schemas, AI safety, billing fakes, credit logic, render dimensions, templates, storage validation, and security helpers. 26 test files and 107 tests passed in the audit run.

### Missing or unverified coverage

- Real Supabase integration with migrations and RLS.
- Auth callback, verification, OAuth, expiry, logout, and account linking.
- Browser-level create-to-export flow.
- Real file upload API integration.
- Renderer assertions that critical text appears in the actual PNG/JPG output.
- Mobile layout and accessibility on real devices.
- Concurrent exports and credit consumption across multiple processes.
- Payment sandbox contract tests against the provider.
- Webhook replay, retry, and reconciliation tests.
- Cleanup/retention scheduler tests.
- AI provider contract and cost-limit tests.
- Durable version persistence and reload behavior.

The E2E and visual suites should be made self-starting through Playwright/Vitest configuration or documented as requiring an explicit running server. Windows `EPERM` in `.vite-temp` should be eliminated in local and CI environments so those suites can be trusted.

## 17. Performance, design, accessibility, and UX

### Performance

The performance check fails because every listed public flyer raster is above the configured 80 KB threshold. Large assets increase initial load, thumbnail cost, memory pressure, and mobile data usage.

Recommended remediation:

- Generate responsive thumbnails and WebP/AVIF variants.
- Keep original artwork only for the full-resolution preview/export path.
- Add width/height metadata and avoid layout shift.
- Lazy-load below-the-fold catalog items.
- Add a CI asset-size budget that distinguishes originals from thumbnails.

### Design checker

The design check currently fails on `brand-profile.tsx`, `export-sheet.tsx`, `flyer-creation-loading.tsx`, `src/lib/export-pdf.ts`, and `src/lib/uploaded-flyer-catalog.ts`.

Some failures may be legitimate violations and some may be checker false positives caused by broad token matching. The checker should be tightened to understand intentional cases, while real colors/effects should be moved to design tokens or explicitly allowlisted with a documented reason.

### Accessibility and UX

The UI includes labels, tooltips, loading states, and error states in several important places. The launch checklist correctly calls for keyboard, 200% zoom, screen-reader, reduced-motion, contrast, and real-device checks, but those checks remain unchecked.

The result-page loading treatment is directionally correct: keep the user in the loading screen while the editor opens rather than returning prematurely to the create screen. This state needs browser-level verification for slow network, failed route transitions, refreshes, and back navigation.

## 18. Deployment and operations

The deployment runbook correctly describes:

- Next-compatible web hosting.
- A private render-worker container.
- Supabase migrations before web deployment.
- Backups and restore verification.
- Scheduled credit resets and cleanup jobs.
- Paystack webhooks and alerting.

However, the repository does not demonstrate that these production pieces are configured or tested. The worker Dockerfile uses the TypeScript runtime path rather than a clearly built production artifact, and queueing, timeouts, resource limits, retry policy, and readiness behavior need to be formalized.

No CI workflow was found that reliably runs all required checks, applies migrations, builds the worker, or blocks deployment on critical failures. A release pipeline is required before launch.

Environment variables include several future integrations such as AI, OTP/email, and error tracking. They should be classified as required, optional, or not implemented so operators do not assume an empty variable means a working integration.

## 19. Documentation and product-plan audit

### Useful documentation

- `docs/PRD.md` provides the product direction and flow requirements.
- `docs/IMPLEMENTATION_PLAN.md` outlines phase work.
- `docs/AI_SPEC.md` contains substantial AI constraints and invariants.
- `docs/DEPLOYMENT.md` contains a useful deployment checklist.
- `docs/LAUNCH_CHECKLIST.md` correctly marks several important release checks as incomplete.
- `docs/PHASE12_COMPLETION.md` openly documents that production AI is not configured.

### Documentation inconsistencies

- The README/implementation plan still describe some specifications as future work even though the AI specification is substantial.
- `docs/TEMPLATE_SPEC.md` remains insufficient for implementation of a real renderer.
- The PRD is still marked Draft and contains unresolved assumptions.
- `docs/DECISIONS.md` contains decisions still marked `Ask`.
- Legal pages explicitly identify themselves as drafts.
- The product copy should not imply completed AI personalization while providers and renderer are unavailable.
- Several documents contain mojibake text such as malformed quote characters; normalize repository text to UTF-8.

The next documentation milestone should be a single “MVP readiness contract” that states exactly which capabilities are production-backed, which are demo-only, and what acceptance test proves each one.

## 20. What is genuinely done

The following work is materially implemented and can be retained as the foundation:

1. Next.js application structure and route surface.
2. Shared schemas and server/client separation.
3. Flyer creation, library, editor/result, template, brand, billing, settings, and onboarding UI surfaces.
4. Loading, dirty, error, tooltip, and version-selection UX patterns.
5. Template catalog and legacy alias compatibility.
6. Storage validation, signed URL concepts, and SVG sanitization.
7. AI schema, safety, retry, limits, and unavailable-provider behavior.
8. Credit ledger and billing service contracts.
9. Paystack webhook verification and idempotency design.
10. Supabase migrations and RLS design for the intended production model.
11. Analytics, audit, render-job, and observability abstractions.
12. Unit/integration tests that pass in the current environment.
13. Successful Next.js production build.
14. Security bundle check.

These items represent a good foundation, but the word “implemented” should be interpreted as “implemented in the current prototype architecture” until the runtime is switched to durable services.

## 21. Remaining work, prioritized

### P0 — Required before public launch

1. **Connect runtime persistence.** Replace default in-memory repositories with Supabase/Postgres and Supabase Storage. Keep the memory adapter for tests only.
2. **Implement real authentication.** Complete email magic-link verification and Google OAuth callbacks, or explicitly adopt Supabase Auth end-to-end. Remove the auto-verified development sign-in path from production builds.
3. **Implement the actual renderer.** Render structured content, brand data, images, typography, regions, safe areas, and critical text. Run output validation on every generated format.
4. **Make export transactional.** Guarantee credit refund/cleanup for every failure after consumption, including signed URL and storage failures.
5. **Make credits and payments durable.** Use database transactions/RPCs and verify concurrency/idempotency against a real database.
6. **Choose and configure production providers.** AI, email/OTP if required, error tracking, and live payment gateway.
7. **Replace mocked result-page refinement.** Route prompts through validated AI revision plus canonical rendering and persistence.
8. **Define and enforce production limits.** Upload body size, render request size, rate limits, timeouts, cache bounds, and worker resource limits.
9. **Complete legal/support readiness.** Approve privacy, terms, refund policy, and a real support address before accepting payments.

### P1 — Required for a credible MVP

1. Connect create-page photo selection to upload and draft content.
2. Persist flyer versions and restore them after reload/device change.
3. Complete onboarding redirect and brand profile persistence.
4. Add light/dark/system theme support and test it on real devices.
5. Write the full template specification and populate meaningful regions/palettes/licenses.
6. Add real Supabase integration/RLS tests.
7. Add browser E2E tests for sign-in, create, upload, edit, render, and export.
8. Add renderer output tests that verify critical text and dimensions.
9. Add provider sandbox tests for AI and Paystack.
10. Add CI for lint, typecheck, unit/integration, browser, design, performance, security, build, and migration validation.

### P2 — Quality, operations, and polish

1. Generate optimized thumbnails and responsive image formats.
2. Fix or refine the design-token checker.
3. Consolidate the unused/legacy `flyer-editor.tsx` path to avoid UI drift.
4. Add durable analytics and external error tracking.
5. Add scheduled cleanup, credit reset, reconciliation, and alert jobs.
6. Harden worker authentication and network policy.
7. Complete keyboard, screen-reader, reduced-motion, contrast, zoom, and real-device testing.
8. Normalize repository encoding and user-facing copy.

### P3 — Post-MVP

The repository documentation correctly leaves team seats, shared brand kits, scheduling, native/installable app work, and broader campaign/social publishing outside the immediate scope. These should remain deferred until the single-user create-to-export path is durable and measurable.

## 22. Recommended implementation order

1. Freeze the current prototype behavior with explicit demo-mode labels and tests.
2. Implement Supabase Auth and persistent repositories/storage.
3. Make one complete persisted path work: create draft -> upload -> render -> save version -> reopen.
4. Replace the resize-only worker with structured rendering and critical-text validation.
5. Connect the result-page refinement action to the validated AI/revision pipeline.
6. Make credits/export/payment flows database-transactional and run provider sandbox tests.
7. Finish onboarding, theme, create-photo integration, and version persistence.
8. Add CI, browser tests, real-device checks, and operations jobs.
9. Optimize assets and address design/accessibility findings.
10. Only then enable live payments and public launch.

## 23. Definition of done for the MVP

The product should not be considered MVP-complete until all of the following are true:

- A user can authenticate through a real verified identity flow.
- A user can create a flyer, including selected photos, and reopen it after a server restart.
- The rendered output contains the requested business name, offer, contact details, brand data, and selected imagery.
- Every format passes dimension, overflow, safe-area, and critical-text checks.
- A prompt revision produces a new persisted version or returns a clear supported error; it never displays a fabricated result.
- Credits, exports, refunds, payments, and webhook retries remain correct across concurrent requests and restarts.
- Signed asset URLs and ownership checks work through real storage.
- The app has a documented backup/restore process, cleanup jobs, alerts, and a deployment pipeline.
- Legal, support, accessibility, mobile, performance, and privacy checks are approved.
- Unit, integration, browser, visual, security, design, performance, and build gates are green in CI.

## 24. Key files reviewed

### Application and product UI

- `src/app/layout.tsx`
- `src/app/(app)/app/layout.tsx`
- `src/app/(app)/app/create/page.tsx`
- `src/app/(app)/app/create/[draftId]/page.tsx`
- `src/app/(app)/app/create/ai/page.tsx`
- `src/app/(app)/app/flyers/page.tsx`
- `src/app/(app)/app/onboarding/page.tsx`
- `src/components/sharpflyer/create-flyer-page.tsx`
- `src/components/sharpflyer/flyer-result-page.tsx`
- `src/components/sharpflyer/flyer-editor.tsx`
- `src/components/sharpflyer/my-flyers.tsx`
- `src/components/sharpflyer/app-shell.tsx`

### Server services

- `src/server/db/client.ts`
- `src/server/auth/index.ts`
- `src/server/account/index.ts`
- `src/server/flyers/index.ts`
- `src/server/storage/index.ts`
- `src/server/templates/index.ts`
- `src/server/render/client.ts`
- `src/server/ai/index.ts`
- `src/server/ai/providers/index.ts`
- `src/server/credits/index.ts`
- `src/server/billing/index.ts`
- `src/server/billing/provider.ts`
- `src/server/analytics/index.ts`
- `src/server/observability/index.ts`

### Rendering and catalog

- `render-worker/src/engine/render.ts`
- `render-worker/src/engine/fit.ts`
- `render-worker/src/engine/validate/output.ts`
- `render-worker/src/server.ts`
- `render-worker/Dockerfile`
- `src/lib/uploaded-flyer-catalog.ts`

### Database and operations

- `supabase/migrations/20261116000001_core_schema.sql`
- `supabase/migrations/20261116000002_credit_ledger.sql`
- `supabase/migrations/20261116000003_storage_buckets.sql`
- `supabase/migrations/20261117000001_billing.sql`
- `supabase/migrations/20261118000001_ai_requests.sql`
- `supabase/migrations/20261119000001_analytics_audit_render.sql`
- `supabase/migrations/20261119000002_ai_design_requests.sql`
- `docs/DEPLOYMENT.md`
- `docs/LAUNCH_CHECKLIST.md`
- `.env.example`

### Verification and documentation

- `package.json`
- `scripts/check-design.mjs`
- `scripts/check-performance.mjs`
- `tests/unit/*`
- `tests/integration/*`
- `tests/e2e/*`
- `tests/visual/*`
- `tests/ai-eval/*`
- `docs/PRD.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/AI_SPEC.md`
- `docs/TEMPLATE_SPEC.md`
- `docs/PHASE12_COMPLETION.md`

## Final conclusion

iFlyerAI has a credible prototype foundation and a thoughtful set of schemas, service boundaries, migrations, and tests. The project’s main risk is not lack of UI; it is that the current runtime still behaves like a single-process demo while the product and documentation describe a persistent, AI-assisted, personalized flyer platform.

The next milestone should be called **production-backed vertical slice**: real auth, real persistence, real storage, real composition rendering, and one durable create-to-export journey. Once that slice works end to end, the remaining frontend polish and additional product features will have a reliable foundation.
