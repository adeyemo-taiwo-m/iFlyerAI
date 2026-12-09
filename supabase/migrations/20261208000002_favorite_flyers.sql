create table if not exists public.favorite_flyers (
  user_id uuid not null references auth.users(id) on delete cascade,
  flyer_id uuid not null references public.flyers(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, flyer_id)
);

create index if not exists favorite_flyers_user_created_idx
  on public.favorite_flyers (user_id, created_at desc);

alter table public.favorite_flyers enable row level security;

create policy "favorite_flyers_select_own" on public.favorite_flyers
  for select using (auth.uid() = user_id);

create policy "favorite_flyers_insert_own" on public.favorite_flyers
  for insert with check (auth.uid() = user_id);

create policy "favorite_flyers_delete_own" on public.favorite_flyers
  for delete using (auth.uid() = user_id);
