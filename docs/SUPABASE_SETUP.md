# Supabase setup and verification

This project uses Supabase Postgres, Auth, and private Storage. The SQL files in
`supabase/migrations/` are the source of truth. Do not manually create duplicate
tables in the Supabase dashboard.

## 1. Configure local secrets

Create an ignored local environment file:

```powershell
Copy-Item .env.example .env.local
```

Edit `.env.local` and set:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

The service-role key is server-only. Never put it in a `NEXT_PUBLIC_*` variable,
the browser, a migration, a seed file, or a committed file. If the service-role
key previously pasted into a tracked file was real, rotate it in Supabase before
using this project.

## 2. Apply all tables, functions, policies, and buckets

From the repository root, authenticate and link the Supabase CLI to the project:

```powershell
npx supabase@latest login
npx supabase@latest link --project-ref YOUR_PROJECT_REF
npx supabase@latest db push
```

`db push` applies the migrations in timestamp order. The link step may request the
database password; enter it interactively and do not save it in the repository.

The migrations create these application tables:

- `profiles`, `templates`, `assets`, `brand_profiles`, `flyers`, `flyer_versions`
- `credit_ledger`
- `payments`, `subscriptions`, `webhook_events`
- `ai_requests`, `analytics_events`, `audit_logs`, `render_jobs`
- `favorite_flyers`, `storage_upload_sessions`

They also create the credit RPCs, ownership/RLS policies, and private `uploads`
and `renders` Storage buckets. Do not make either bucket public.

## 3. Configure Supabase Auth

In Supabase Dashboard → Authentication → URL Configuration:

- Set the local Site URL to `http://localhost:3000` during local testing.
- Add `http://localhost:3000/auth/callback` to Redirect URLs.
- Add `http://127.0.0.1:3000/auth/callback` if testing with that hostname.
- Add the production URL and its `/auth/callback` route before deployment.

In Authentication → Providers:

- Enable Email.
- Configure production SMTP and a verified sender domain before relying on
  magic links outside local testing.
- Enable Google only after its OAuth client and callback settings are ready; the
  current production slice is email magic-link authentication.

The application exchanges the one-time code at `/auth/callback`. A successful
login should create or update the matching `profiles` row and grant starter
credits once through the server bootstrap path.

## 4. Template and seed data

`supabase/seed.sql` is currently a placeholder. The app catalog is in
`src/lib/uploaded-flyer-catalog.ts`, and creating a draft upserts the selected
template so the foreign key is satisfied. For a complete admin catalog and a
repeatable fresh environment, the next implementation task is to add an
idempotent template seed/sync command and run it after `db push`.

Until that command exists, create one test draft from each template family and
confirm the corresponding rows appear in `public.templates`; do not treat this
as the final seeding solution.

## 5. Run the application

```powershell
pnpm dev
```

Then verify this production-backed path with a real test email:

1. Request a magic link and complete `/auth/callback`.
2. Complete onboarding and confirm a row exists in `profiles`.
3. Select a template and create a draft; confirm a row exists in `flyers` and the
   selected template exists in `templates`.
4. Upload a logo or product photo; confirm an `assets` row, a
   `storage_upload_sessions` row, and an object under the user folder in the
   private `uploads` bucket.
5. Save and preview the flyer; reload the page and confirm the draft survives a
   server restart.
6. Export the flyer; confirm a `flyer_versions` row, a rendered asset under the
   user folder in `renders`, and the expected credit-ledger entries.
7. Sign in as a second user and verify the first user's flyer, assets, versions,
   and signed URLs cannot be accessed.

## 6. Useful dashboard verification queries

Run these read-only queries in Supabase SQL Editor after `db push`:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;

select id, name, public, file_size_limit
from storage.buckets
where id in ('uploads', 'renders')
order by id;

select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in ('consume_credit', 'refund_credit', 'grant_credits')
order by routine_name;
```

Expected storage output is two private buckets: `uploads` (10 MiB limit) and
`renders` (20 MiB limit). The app performs ownership checks with the server-side
service-role client; the service-role key must therefore be present in the
deployed server environment.

## 7. Before production

- Set `NEXT_PUBLIC_APP_URL` to the real HTTPS domain.
- Add the production Auth callback URL and configure SMTP.
- Set the production Supabase URL, anon key, and service-role key in the hosting
  provider's server environment; never commit them.
- Run `npx supabase@latest db push` from CI or the release operator workflow.
- Enable backups and verify a restore.
- Configure the render worker URL/secret, payment webhook URL/secret, and any
  selected AI provider keys.
- Add rate limiting and body-size protection to analytics and upload endpoints.
- Remove development fallback secrets and complete the durable analytics,
  billing, cleanup, and live Supabase integration-test work listed in the
  project checklist.

<!--  -->

5. Important remaining items:

- supabase/seed.sql is still a placeholder; templates need a proper seed/sync command.
- Live Supabase/RLS integration tests still need to be run.
- Analytics, admin summaries, AI cost tracking, and some billing paths still use in-memory state.
- Upload rate limiting and streamed body-size enforcement remain.
- Production fallback secrets still need removal.
- Production SMTP, backups, render worker, Paystack, and AI provider configuration are still required.
