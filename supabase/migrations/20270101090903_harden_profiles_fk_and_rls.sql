-- Forward migration: harden user_profiles FK, constraints, privilege escalation guard,
-- active-user RLS check on coaches, and least-privileged default for new signups.

-- 1. Clean up any orphaned coach_id references before adding the foreign key constraint.
update public.user_profiles up
set coach_id = null
where up.coach_id is not null
  and not exists (
    select 1
    from public.coaches c
    where c.id = up.coach_id
  );

-- 2. Add foreign key constraint and partial index for coach_id.
alter table public.user_profiles
  add constraint user_profiles_coach_id_fkey
  foreign key (coach_id) references public.coaches (id) on delete set null;

create index user_profiles_coach_id_idx
  on public.user_profiles (coach_id)
  where coach_id is not null;

-- 3. Enforce non-empty full_name with minimal locking (NOT VALID -> VALIDATE).
alter table public.user_profiles
  add constraint user_profiles_full_name_length_check
  check (char_length(trim(full_name)) >= 2) not valid;

alter table public.user_profiles
  validate constraint user_profiles_full_name_length_check;

-- 4. Helper checking whether the caller has an active profile in public.user_profiles.
create or replace function private.is_active_user()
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
      and active = true
  );
$$;

revoke all on function private.is_active_user() from public, anon;
grant execute on function private.is_active_user() to authenticated;

-- 5. Restrict coaches SELECT policy to active users only.
alter policy "Authenticated users can view coaches"
  on public.coaches
  rename to "Active users can view coaches";

alter policy "Active users can view coaches"
  on public.coaches
  using ((select private.is_active_user()));

-- 6. Allow active users to update their own non-privileged profile fields, while blocking
--    any privilege/account-state escalation via a BEFORE UPDATE trigger.
create or replace function private.prevent_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null and not (select private.is_head_admin()) then
    if new.email is distinct from old.email
      or new.is_head_admin is distinct from old.is_head_admin
      or new.coach_id is distinct from old.coach_id
      or new.role_model_id is distinct from old.role_model_id
      or new.active is distinct from old.active
    then
      raise exception 'Only head admin can modify privileged profile fields.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.prevent_profile_privilege_escalation() from public, anon, authenticated;

create trigger trg_user_profiles_prevent_privilege_escalation
  before update on public.user_profiles
  for each row execute function private.prevent_profile_privilege_escalation();

create policy "Active users can update own profile"
  on public.user_profiles
  for update
  to authenticated
  using ((select auth.uid()) = id and active = true)
  with check ((select auth.uid()) = id and active = true);

-- 7. Default new non-admin auth signups to inactive until approved by Head Admin.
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
  values (new.id, lower(new.email), v_full_name, v_title, v_is_admin, v_is_admin)
  on conflict (id) do update
  set email = excluded.email,
      full_name = excluded.full_name,
      title = excluded.title,
      is_head_admin = excluded.is_head_admin;

  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;
