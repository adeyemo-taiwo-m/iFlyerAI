-- Align the persistent schema with the current brand-profile and preview-version contracts.
-- Additive only: existing rows remain valid and all new fields are nullable.

alter table public.brand_profiles
  add column if not exists tagline text,
  add column if not exists instagram_handle text,
  add column if not exists website text,
  add column if not exists font_family text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'brand_profiles_font_family_check'
      and conrelid = 'public.brand_profiles'::regclass
  ) then
    alter table public.brand_profiles
      add constraint brand_profiles_font_family_check
      check (font_family is null or font_family in ('Inter', 'Noto Sans', 'DM Sans'));
  end if;
end
$$;

alter table public.flyer_versions
  add column if not exists source_asset_hash text;

-- Pending uploads are server-owned sessions. The browser only receives an opaque
-- upload id; bytes are written to private Supabase Storage after ownership and
-- expiry checks in the server route.
create table if not exists public.storage_upload_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('logo', 'product_image')),
  file_name text not null,
  declared_mime_type text not null check (declared_mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml')),
  declared_size_bytes integer not null check (declared_size_bytes > 0),
  bucket_path text not null unique,
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists storage_upload_sessions_user_idx
  on public.storage_upload_sessions (user_id, created_at desc);

alter table public.storage_upload_sessions enable row level security;
-- Session rows are accessed only by server-side service-role code.
