create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null,
  title text not null default '',
  is_head_admin boolean not null default false,
  coach_id uuid null,
  role_model_id text null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_profiles_active_admin_idx
  on public.user_profiles (id)
  where is_head_admin = true and active = true;

create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_updated_at();

create or replace function private.is_head_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_profiles
    where id = (select auth.uid())
      and is_head_admin = true
      and active = true
  );
$$;

revoke all on function private.is_head_admin() from public, anon;
grant execute on function private.is_head_admin() to authenticated;

alter table public.user_profiles enable row level security;

revoke all on public.user_profiles from public, anon;
grant select, insert, update, delete on public.user_profiles to authenticated;

create policy "Users can view own profile or head admin views all"
  on public.user_profiles
  for select
  to authenticated
  using ((select auth.uid()) = id or (select private.is_head_admin()));

create policy "Head admin can insert profiles"
  on public.user_profiles
  for insert
  to authenticated
  with check ((select private.is_head_admin()));

create policy "Head admin can update profiles"
  on public.user_profiles
  for update
  to authenticated
  using ((select private.is_head_admin()))
  with check ((select private.is_head_admin()));

create policy "Head admin can delete non-admin profiles"
  on public.user_profiles
  for delete
  to authenticated
  using ((select private.is_head_admin()) and is_head_admin = false);

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_admin boolean;
  v_full_name text;
  v_title text;
begin
  v_is_admin := lower(coalesce(new.email, '')) = 'admin@sonsukwon.ua'
    or coalesce(new.raw_app_meta_data->>'role', '') = 'head_admin';

  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
    case when v_is_admin then 'Сергій Герасименко' else coalesce(new.email, 'Користувач') end
  );

  v_title := coalesce(
    nullif(trim(new.raw_user_meta_data->>'title'), ''),
    case when v_is_admin then 'Головний адмін · V Дан' else '' end
  );

  insert into public.user_profiles (id, email, full_name, title, is_head_admin, active)
  values (new.id, lower(new.email), v_full_name, v_title, v_is_admin, true)
  on conflict (id) do update
  set email = excluded.email,
      full_name = excluded.full_name,
      title = excluded.title,
      is_head_admin = excluded.is_head_admin;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create table public.coaches (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  belt_rank text not null check (
    belt_rank in (
      '10_gup','9_gup','8_gup','7_gup','6_gup','5_gup','4_gup','3_gup','2_gup','1_gup',
      '1_dan','2_dan','3_dan','4_dan','5_dan','6_dan'
    )
  ),
  experience_years integer not null default 0 check (experience_years >= 0 and experience_years <= 60),
  specialization text not null default '',
  bio text not null default '',
  phone text not null default '',
  gym_location text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index coaches_full_name_idx on public.coaches (full_name);
create index coaches_active_idx on public.coaches (active);

create trigger trg_coaches_updated_at
  before update on public.coaches
  for each row execute function public.set_updated_at();

alter table public.coaches enable row level security;

revoke all on public.coaches from public, anon;
grant select, insert, update, delete on public.coaches to authenticated;

create policy "Authenticated users can view coaches"
  on public.coaches
  for select
  to authenticated
  using (true);

create policy "Head admin can insert coaches"
  on public.coaches
  for insert
  to authenticated
  with check ((select private.is_head_admin()));

create policy "Head admin can update coaches"
  on public.coaches
  for update
  to authenticated
  using ((select private.is_head_admin()))
  with check ((select private.is_head_admin()));

create policy "Head admin can delete coaches"
  on public.coaches
  for delete
  to authenticated
  using ((select private.is_head_admin()));
