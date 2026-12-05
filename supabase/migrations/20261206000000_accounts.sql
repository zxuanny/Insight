-- LakuLaba accounts: one profile and one saved costing state per user.
-- Run once in the Supabase SQL editor. Every row is private to its owner (RLS).

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  business_type text not null check (business_type in ('sme', 'franchise')),
  shop_name text,
  created_at timestamptz not null default now()
);

create table public.costing_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.costing_state enable row level security;

-- Signed-in users only (no anon access); each user sees and writes only their own row.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (auth.uid() = id);
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "profiles: update own" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

create policy "costing_state: read own" on public.costing_state
  for select to authenticated using (auth.uid() = user_id);
create policy "costing_state: insert own" on public.costing_state
  for insert to authenticated with check (auth.uid() = user_id);
create policy "costing_state: update own" on public.costing_state
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Table privileges: nothing for anon; authenticated may read/insert/update (RLS narrows to own rows).
revoke all on public.profiles, public.costing_state from anon;
grant select, insert, update on public.profiles, public.costing_state to authenticated;
