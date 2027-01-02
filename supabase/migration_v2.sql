-- AuraPrep 2.5.0. Run AFTER schema.sql, in Supabase Dashboard > SQL Editor. Safe to re-run.

alter table public.profiles add column if not exists avatar_id smallint check (avatar_id between 1 and 8);

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
grant update (display_name, avatar_id) on public.profiles to authenticated;

-- private details: only the owner can see or change them. No age is stored.
create table if not exists public.profile_private (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text check (char_length(full_name) <= 80),
  class text check (char_length(class) <= 20),
  school text check (char_length(school) <= 120),
  city text check (char_length(city) <= 80),
  prefs jsonb not null default '{}'::jsonb check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 8192)
);

create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 262144),
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- the database owns rev and updated_at
create or replace function public.stamp_progress()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.rev := 1; else new.rev := old.rev + 1; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists stamp_progress on public.user_progress;
create trigger stamp_progress before insert or update on public.user_progress
  for each row execute function public.stamp_progress();

alter table public.profile_private enable row level security;
alter table public.user_progress enable row level security;

drop policy if exists "private own select" on public.profile_private;
create policy "private own select" on public.profile_private for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "private own insert" on public.profile_private;
create policy "private own insert" on public.profile_private for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "private own update" on public.profile_private;
create policy "private own update" on public.profile_private for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "progress own select" on public.user_progress;
create policy "progress own select" on public.user_progress for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "progress own insert" on public.user_progress;
create policy "progress own insert" on public.user_progress for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "progress own update" on public.user_progress;
create policy "progress own update" on public.user_progress for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.profile_private, public.user_progress from anon, authenticated;
grant select, insert, update on public.profile_private, public.user_progress to authenticated;

-- new accounts: use the typed name, else the first name from Google, else 'Student'
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(
    nullif(left(trim(new.raw_user_meta_data->>'display_name'), 30), ''),
    nullif(left(split_part(trim(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', '')), ' ', 1), 30), ''),
    'Student'))
  on conflict (id) do nothing;
  return new;
end $$;

-- OPTIONAL, ONCE, BEFORE LAUNCH: remove old TEST scores from the server (phones keep their own data).
-- delete from public.quiz_scores where item_id like 'quiz:%' and item_id not like '%:c2';
