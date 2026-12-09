-- A flyer version is created when a preview is generated, then receives its
-- export asset when the user exports that exact snapshot.
alter table public.flyer_versions
  add column if not exists preview_asset_id uuid references public.assets(id) on delete restrict;

create index if not exists flyer_versions_preview_asset_id_idx
  on public.flyer_versions (preview_asset_id);
