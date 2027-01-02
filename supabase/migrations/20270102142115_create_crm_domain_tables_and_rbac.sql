-- Forward migration: create all CRM domain and RBAC tables, indexes, constraints,
-- atomic RPCs, private authorization helpers, and least-privilege RLS policies.

-- ============================================================================
-- 1. RBAC: public.role_models + user_profiles FK
-- ============================================================================

create table public.role_models (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(trim(name)) >= 2),
  description text not null default '',
  system_default boolean not null default false,
  permissions jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_role_models_updated_at
  before update on public.role_models
  for each row execute function public.set_updated_at();

create or replace function private.prevent_system_role_model_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.system_default then
    raise exception 'System default role model cannot be deleted.';
  end if;
  return old;
end;
$$;

revoke all on function private.prevent_system_role_model_delete() from public, anon, authenticated;

create trigger trg_role_models_prevent_system_delete
  before delete on public.role_models
  for each row execute function private.prevent_system_role_model_delete();

insert into public.role_models (id, name, description, system_default, permissions)
values
  (
    'role-coach-default',
    'Тренер (базовий)',
    'Бачить лише власні групи та власних учнів, проставляє присутність тільки за поточний місяць. Доступ до інших модулів вимкнено.',
    true,
    '{
      "dashboard": { "enabled": false, "scope": "own" },
      "athletes": { "enabled": false, "scope": "own", "create": true, "edit": true, "changeBelt": false, "reassignCoach": false, "delete": false },
      "groups": { "enabled": true, "groupsScope": "own", "studentsScope": "own", "markAttendance": true, "attendancePeriod": "current_month", "editAmounts": false, "manageGroups": false, "viewReport": false },
      "coaches": { "enabled": false, "viewRatings": true, "viewProfiles": true, "manage": false },
      "competitions": { "enabled": false, "manage": false, "manageResults": false },
      "applications": { "enabled": false, "scope": "own", "submit": true, "withdraw": true, "approve": false },
      "attestations": { "enabled": false, "scope": "own", "manageSessions": false, "addCandidate": true, "evaluate": false },
      "ratings": { "enabled": false, "scope": "own" },
      "season_best": { "enabled": false, "approve": false }
    }'::jsonb
  ),
  (
    'role-senior-coach',
    'Старший тренер',
    'Доступ до основних робочих модулів, усіх груп і відміток за будь-який місяць, перегляд звітів (без керування доступами та зміною поясів).',
    false,
    '{
      "dashboard": { "enabled": true, "scope": "all" },
      "athletes": { "enabled": true, "scope": "all", "create": true, "edit": true, "changeBelt": false, "reassignCoach": false, "delete": false },
      "groups": { "enabled": true, "groupsScope": "all", "studentsScope": "all", "markAttendance": true, "attendancePeriod": "any_month", "editAmounts": true, "manageGroups": false, "viewReport": true },
      "coaches": { "enabled": false, "viewRatings": true, "viewProfiles": true, "manage": false },
      "competitions": { "enabled": true, "manage": false, "manageResults": false },
      "applications": { "enabled": true, "scope": "all", "submit": true, "withdraw": true, "approve": false },
      "attestations": { "enabled": true, "scope": "all", "manageSessions": false, "addCandidate": true, "evaluate": false },
      "ratings": { "enabled": true, "scope": "all" },
      "season_best": { "enabled": true, "approve": false }
    }'::jsonb
  )
on conflict (id) do nothing;

-- Clean up any orphaned role_model_id references before adding FK.
update public.user_profiles up
set role_model_id = null
where up.role_model_id is not null
  and not exists (
    select 1
    from public.role_models rm
    where rm.id = up.role_model_id
  );

alter table public.user_profiles
  add constraint user_profiles_role_model_id_fkey
  foreign key (role_model_id) references public.role_models (id) on delete restrict;

create index user_profiles_role_model_id_idx
  on public.user_profiles (role_model_id)
  where role_model_id is not null;

alter table public.role_models enable row level security;

revoke all on public.role_models from public, anon;
grant select, insert, update, delete on public.role_models to authenticated;

create policy "Head admin views all role models or active user views assigned"
  on public.role_models
  for select
  to authenticated
  using (
    (select private.is_head_admin())
    or id = (
      select up.role_model_id
      from public.user_profiles up
      where up.id = (select auth.uid())
        and up.active = true
    )
  );

create policy "Head admin can insert role models"
  on public.role_models
  for insert
  to authenticated
  with check ((select private.is_head_admin()));

create policy "Head admin can update role models"
  on public.role_models
  for update
  to authenticated
  using ((select private.is_head_admin()))
  with check ((select private.is_head_admin()));

create policy "Head admin can delete non-system role models"
  on public.role_models
  for delete
  to authenticated
  using ((select private.is_head_admin()) and system_default = false);

-- ============================================================================
-- 2. Private RBAC helper functions
-- ============================================================================

create or replace function private.current_coach_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select up.coach_id
  from public.user_profiles up
  where up.id = (select auth.uid())
    and up.active = true;
$$;

create or replace function private.current_permissions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select rm.permissions
  from public.user_profiles up
  join public.role_models rm on rm.id = up.role_model_id
  where up.id = (select auth.uid())
    and up.active = true;
$$;

create or replace function private.has_perm(p_module text, p_key text default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select private.is_head_admin()) then true
    else coalesce((
      select
        coalesce((rm.permissions -> p_module ->> 'enabled')::boolean, false)
        and (
          p_key is null
          or coalesce((rm.permissions -> p_module ->> p_key)::boolean, false)
        )
      from public.user_profiles up
      join public.role_models rm on rm.id = up.role_model_id
      where up.id = (select auth.uid())
        and up.active = true
    ), false)
  end;
$$;

create or replace function private.perm_text(p_module text, p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_permissions() -> p_module ->> p_key;
$$;

create or replace function private.can_view_all_athletes()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_head_admin())
    or ((select private.has_perm('athletes', null)) and (select private.perm_text('athletes', 'scope')) = 'all')
    or ((select private.has_perm('groups', null)) and (select private.perm_text('groups', 'studentsScope')) = 'all')
    or ((select private.has_perm('dashboard', null)) and (select private.perm_text('dashboard', 'scope')) = 'all')
    or ((select private.has_perm('ratings', null)) and (select private.perm_text('ratings', 'scope')) = 'all')
    or ((select private.has_perm('applications', null)) and (select private.perm_text('applications', 'scope')) = 'all')
    or ((select private.has_perm('attestations', null)) and (select private.perm_text('attestations', 'scope')) = 'all')
    or (select private.has_perm('competitions', null))
    or (select private.has_perm('season_best', null))
    or (select private.has_perm('coaches', 'viewRatings'));
$$;

create or replace function private.can_view_athlete_coach(p_coach_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.can_view_all_athletes())
    or (
      (select private.is_active_user())
      and p_coach_id is not null
      and p_coach_id = (select private.current_coach_id())
    );
$$;

create or replace function private.can_mark_attendance_month(p_month text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_head_admin())
    or (
      (select private.has_perm('groups', 'markAttendance'))
      and (
        (select private.perm_text('groups', 'attendancePeriod')) = 'any_month'
        or p_month = to_char((now() at time zone 'Europe/Kyiv'), 'YYYY-MM')
      )
    );
$$;

create or replace function private.can_edit_amount_month(p_month text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_head_admin())
    or (
      (select private.has_perm('groups', 'editAmounts'))
      and (
        (select private.perm_text('groups', 'attendancePeriod')) = 'any_month'
        or p_month = to_char((now() at time zone 'Europe/Kyiv'), 'YYYY-MM')
      )
    );
$$;

revoke all on function private.current_coach_id() from public, anon;
revoke all on function private.current_permissions() from public, anon;
revoke all on function private.has_perm(text, text) from public, anon;
revoke all on function private.perm_text(text, text) from public, anon;
revoke all on function private.can_view_all_athletes() from public, anon;
revoke all on function private.can_view_athlete_coach(uuid) from public, anon;
revoke all on function private.can_mark_attendance_month(text) from public, anon;
revoke all on function private.can_edit_amount_month(text) from public, anon;

grant execute on function private.current_coach_id() to authenticated;
grant execute on function private.current_permissions() to authenticated;
grant execute on function private.has_perm(text, text) to authenticated;
grant execute on function private.perm_text(text, text) to authenticated;
grant execute on function private.can_view_all_athletes() to authenticated;
grant execute on function private.can_view_athlete_coach(uuid) to authenticated;
grant execute on function private.can_mark_attendance_month(text) to authenticated;
grant execute on function private.can_edit_amount_month(text) to authenticated;

-- Update coaches write policies to honor role_models coaches.manage permission.
alter policy "Head admin can insert coaches"
  on public.coaches
  with check ((select private.has_perm('coaches', 'manage')));

alter policy "Head admin can update coaches"
  on public.coaches
  using ((select private.has_perm('coaches', 'manage')))
  with check ((select private.has_perm('coaches', 'manage')));

alter policy "Head admin can delete coaches"
  on public.coaches
  using ((select private.has_perm('coaches', 'manage')));

-- ============================================================================
-- 3. public.athletes
-- ============================================================================

create table public.athletes (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) >= 2),
  birth_date date not null,
  weight_kg numeric(5,1) not null check (weight_kg >= 10 and weight_kg <= 180),
  belt_rank text not null check (
    belt_rank in (
      '10_gup','9_gup','8_gup','7_gup','6_gup','5_gup','4_gup','3_gup','2_gup','1_gup',
      '1_dan','2_dan','3_dan','4_dan','5_dan','6_dan'
    )
  ),
  coach_id uuid not null references public.coaches (id) on delete restrict,
  active boolean not null default true,
  phone text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index athletes_coach_id_idx on public.athletes (coach_id);
create index athletes_full_name_idx on public.athletes (full_name);
create index athletes_active_idx on public.athletes (active);

create trigger trg_athletes_updated_at
  before update on public.athletes
  for each row execute function public.set_updated_at();

create or replace function private.guard_athlete_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    if new.belt_rank is distinct from old.belt_rank
      and not (select private.has_perm('athletes', 'changeBelt'))
      and not (select private.has_perm('attestations', 'evaluate'))
    then
      raise exception 'Insufficient permissions to change athlete belt rank.';
    end if;

    if new.coach_id is distinct from old.coach_id
      and not (select private.has_perm('athletes', 'reassignCoach'))
    then
      raise exception 'Insufficient permissions to reassign athlete coach.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.guard_athlete_privileged_fields() from public, anon, authenticated;

create trigger trg_athletes_guard_privileged_fields
  before update on public.athletes
  for each row execute function private.guard_athlete_privileged_fields();

alter table public.athletes enable row level security;

revoke all on public.athletes from public, anon;
grant select, insert, update, delete on public.athletes to authenticated;

create policy "Active users can view permitted athletes"
  on public.athletes
  for select
  to authenticated
  using ((select private.can_view_athlete_coach(coach_id)));

create policy "Permitted users can insert athletes"
  on public.athletes
  for insert
  to authenticated
  with check (
    (select private.has_perm('athletes', 'create'))
    and (
      (select private.has_perm('athletes', 'reassignCoach'))
      or coach_id = (select private.current_coach_id())
    )
    and (
      (select private.has_perm('athletes', 'changeBelt'))
      or belt_rank = '10_gup'
    )
  );

create policy "Permitted users can update athletes"
  on public.athletes
  for update
  to authenticated
  using (
    (select private.has_perm('athletes', 'edit'))
    and (
      (select private.is_head_admin())
      or (select private.perm_text('athletes', 'scope')) = 'all'
      or coach_id = (select private.current_coach_id())
    )
  )
  with check (
    (select private.has_perm('athletes', 'edit'))
    and (
      (select private.is_head_admin())
      or (select private.perm_text('athletes', 'scope')) = 'all'
      or coach_id = (select private.current_coach_id())
    )
  );

create policy "Permitted users can delete athletes"
  on public.athletes
  for delete
  to authenticated
  using ((select private.has_perm('athletes', 'delete')));

-- ============================================================================
-- 4. public.competitions
-- ============================================================================

create table public.competitions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  season text not null check (char_length(trim(season)) >= 4),
  start_date date not null,
  end_date date not null,
  registration_deadline date not null,
  location text not null default '',
  level text not null check (level in ('club', 'regional', 'national', 'international')),
  status text not null check (status in ('upcoming', 'registration_open', 'completed')),
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint competitions_dates_check check (end_date >= start_date),
  constraint competitions_deadline_check check (registration_deadline <= start_date)
);

create index competitions_season_idx on public.competitions (season);
create index competitions_start_date_idx on public.competitions (start_date desc);
create index competitions_status_idx on public.competitions (status);

create trigger trg_competitions_updated_at
  before update on public.competitions
  for each row execute function public.set_updated_at();

alter table public.competitions enable row level security;

revoke all on public.competitions from public, anon;
grant select, insert, update, delete on public.competitions to authenticated;

create policy "Active users can view competitions"
  on public.competitions
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "Permitted users can insert competitions"
  on public.competitions
  for insert
  to authenticated
  with check ((select private.has_perm('competitions', 'manage')));

create policy "Permitted users can update competitions"
  on public.competitions
  for update
  to authenticated
  using ((select private.has_perm('competitions', 'manage')))
  with check ((select private.has_perm('competitions', 'manage')));

create policy "Permitted users can delete competitions"
  on public.competitions
  for delete
  to authenticated
  using ((select private.has_perm('competitions', 'manage')));

-- ============================================================================
-- 5. public.competition_results
-- ============================================================================

create table public.competition_results (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  discipline text not null check (discipline in ('tul', 'sparring', 'special_technique', 'power_test')),
  placement text not null check (placement in ('1', '2', '3', 'none')),
  category_athletes_count integer not null check (category_athletes_count >= 1),
  category_label text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint competition_results_placement_count_check check (
    (placement <> '2' or category_athletes_count >= 2)
    and (placement <> '3' or category_athletes_count >= 3)
  )
);

create index competition_results_competition_id_idx on public.competition_results (competition_id);
create index competition_results_athlete_id_idx on public.competition_results (athlete_id);

create trigger trg_competition_results_updated_at
  before update on public.competition_results
  for each row execute function public.set_updated_at();

alter table public.competition_results enable row level security;

revoke all on public.competition_results from public, anon;
grant select, insert, update, delete on public.competition_results to authenticated;

create policy "Active users can view permitted competition results"
  on public.competition_results
  for select
  to authenticated
  using (
    (select private.is_head_admin())
    or exists (
      select 1
      from public.athletes a
      where a.id = athlete_id
        and private.can_view_athlete_coach(a.coach_id)
    )
  );

create policy "Permitted users can insert competition results"
  on public.competition_results
  for insert
  to authenticated
  with check ((select private.has_perm('competitions', 'manageResults')));

create policy "Permitted users can update competition results"
  on public.competition_results
  for update
  to authenticated
  using ((select private.has_perm('competitions', 'manageResults')))
  with check ((select private.has_perm('competitions', 'manageResults')));

create policy "Permitted users can delete competition results"
  on public.competition_results
  for delete
  to authenticated
  using ((select private.has_perm('competitions', 'manageResults')));

-- ============================================================================
-- 6. public.tournament_applications
-- ============================================================================

create table public.tournament_applications (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  submitted_by_coach_id uuid null references public.coaches (id) on delete set null,
  submitted_by_name text not null,
  disciplines text[] not null check (
    cardinality(disciplines) >= 1
    and disciplines <@ array['tul', 'sparring', 'special_technique', 'power_test']::text[]
  ),
  weight_kg numeric(5,1) not null check (weight_kg >= 10 and weight_kg <= 180),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index tournament_applications_active_unique_idx
  on public.tournament_applications (competition_id, athlete_id)
  where status <> 'rejected';

create index tournament_applications_competition_id_idx on public.tournament_applications (competition_id);
create index tournament_applications_athlete_id_idx on public.tournament_applications (athlete_id);
create index tournament_applications_submitted_by_coach_id_idx
  on public.tournament_applications (submitted_by_coach_id)
  where submitted_by_coach_id is not null;

create trigger trg_tournament_applications_updated_at
  before update on public.tournament_applications
  for each row execute function public.set_updated_at();

alter table public.tournament_applications enable row level security;

revoke all on public.tournament_applications from public, anon;
grant select, insert, update, delete on public.tournament_applications to authenticated;

create policy "Permitted users can view applications"
  on public.tournament_applications
  for select
  to authenticated
  using (
    (select private.is_head_admin())
    or (
      (select private.has_perm('applications', null))
      and (
        (select private.perm_text('applications', 'scope')) = 'all'
        or submitted_by_coach_id = (select private.current_coach_id())
        or exists (
          select 1
          from public.athletes a
          where a.id = athlete_id
            and a.coach_id = (select private.current_coach_id())
        )
      )
    )
  );

create policy "Permitted users can submit applications"
  on public.tournament_applications
  for insert
  to authenticated
  with check (
    (select private.has_perm('applications', 'submit'))
    and exists (
      select 1
      from public.competitions c
      where c.id = competition_id
        and c.status <> 'completed'
    )
    and exists (
      select 1
      from public.athletes a
      where a.id = athlete_id
        and a.active = true
        and (
          (select private.is_head_admin())
          or (select private.perm_text('applications', 'scope')) = 'all'
          or a.coach_id = (select private.current_coach_id())
        )
    )
    and (
      status = 'pending'
      or (select private.has_perm('applications', 'approve'))
    )
  );

create policy "Permitted users can update applications"
  on public.tournament_applications
  for update
  to authenticated
  using ((select private.has_perm('applications', 'approve')))
  with check ((select private.has_perm('applications', 'approve')));

create policy "Permitted users can withdraw applications"
  on public.tournament_applications
  for delete
  to authenticated
  using (
    (select private.has_perm('applications', 'approve'))
    or (
      (select private.has_perm('applications', 'withdraw'))
      and status = 'pending'
      and (
        (select private.perm_text('applications', 'scope')) = 'all'
        or submitted_by_coach_id = (select private.current_coach_id())
        or exists (
          select 1
          from public.athletes a
          where a.id = athlete_id
            and a.coach_id = (select private.current_coach_id())
        )
      )
    )
  );

-- ============================================================================
-- 7. public.attestation_sessions & public.attestation_candidates + RPCs
-- ============================================================================

create table public.attestation_sessions (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) >= 2),
  date date not null,
  location text not null default '',
  examiner text not null default '',
  status text not null default 'scheduled' check (status in ('scheduled', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index attestation_sessions_date_idx on public.attestation_sessions (date desc);

create trigger trg_attestation_sessions_updated_at
  before update on public.attestation_sessions
  for each row execute function public.set_updated_at();

alter table public.attestation_sessions enable row level security;

revoke all on public.attestation_sessions from public, anon;
grant select, insert, update, delete on public.attestation_sessions to authenticated;

create policy "Permitted users can view attestation sessions"
  on public.attestation_sessions
  for select
  to authenticated
  using ((select private.has_perm('attestations', null)));

create policy "Permitted users can insert attestation sessions"
  on public.attestation_sessions
  for insert
  to authenticated
  with check ((select private.has_perm('attestations', 'manageSessions')));

create policy "Permitted users can update attestation sessions"
  on public.attestation_sessions
  for update
  to authenticated
  using ((select private.has_perm('attestations', 'manageSessions')))
  with check ((select private.has_perm('attestations', 'manageSessions')));

create policy "Permitted users can delete attestation sessions"
  on public.attestation_sessions
  for delete
  to authenticated
  using ((select private.has_perm('attestations', 'manageSessions')));

create table public.attestation_candidates (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attestation_sessions (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  current_belt text not null check (
    current_belt in (
      '10_gup','9_gup','8_gup','7_gup','6_gup','5_gup','4_gup','3_gup','2_gup','1_gup',
      '1_dan','2_dan','3_dan','4_dan','5_dan','6_dan'
    )
  ),
  target_belt text not null check (
    target_belt in (
      '10_gup','9_gup','8_gup','7_gup','6_gup','5_gup','4_gup','3_gup','2_gup','1_gup',
      '1_dan','2_dan','3_dan','4_dan','5_dan','6_dan'
    )
  ),
  outcome text not null default 'registered' check (outcome in ('registered', 'passed', 'failed')),
  belt_applied boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attestation_candidates_session_athlete_unique unique (session_id, athlete_id)
);

create index attestation_candidates_session_id_idx on public.attestation_candidates (session_id);
create index attestation_candidates_athlete_id_idx on public.attestation_candidates (athlete_id);

create trigger trg_attestation_candidates_updated_at
  before update on public.attestation_candidates
  for each row execute function public.set_updated_at();

alter table public.attestation_candidates enable row level security;

revoke all on public.attestation_candidates from public, anon;
grant select, insert, update, delete on public.attestation_candidates to authenticated;

create policy "Permitted users can view attestation candidates"
  on public.attestation_candidates
  for select
  to authenticated
  using (
    (select private.is_head_admin())
    or (
      (select private.has_perm('attestations', null))
      and (
        (select private.perm_text('attestations', 'scope')) = 'all'
        or exists (
          select 1
          from public.athletes a
          where a.id = athlete_id
            and a.coach_id = (select private.current_coach_id())
        )
      )
    )
  );

create policy "Permitted users can insert attestation candidates"
  on public.attestation_candidates
  for insert
  to authenticated
  with check (
    (select private.has_perm('attestations', 'addCandidate'))
    and outcome = 'registered'
    and belt_applied = false
    and exists (
      select 1
      from public.attestation_sessions s
      where s.id = session_id
        and s.status <> 'completed'
    )
    and exists (
      select 1
      from public.athletes a
      where a.id = athlete_id
        and a.active = true
        and (
          (select private.is_head_admin())
          or (select private.perm_text('attestations', 'scope')) = 'all'
          or a.coach_id = (select private.current_coach_id())
        )
    )
  );

create policy "Permitted users can update attestation candidates"
  on public.attestation_candidates
  for update
  to authenticated
  using ((select private.has_perm('attestations', 'evaluate')))
  with check ((select private.has_perm('attestations', 'evaluate')));

create policy "Permitted users can delete attestation candidates"
  on public.attestation_candidates
  for delete
  to authenticated
  using (
    (select private.has_perm('attestations', 'evaluate'))
    or (
      (select private.has_perm('attestations', 'addCandidate'))
      and outcome = 'registered'
      and belt_applied = false
      and (
        (select private.perm_text('attestations', 'scope')) = 'all'
        or exists (
          select 1
          from public.athletes a
          where a.id = athlete_id
            and a.coach_id = (select private.current_coach_id())
        )
      )
    )
  );

create or replace function public.set_attestation_outcome(
  p_candidate_id uuid,
  p_outcome text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_candidate public.attestation_candidates%rowtype;
  v_belt_applied boolean;
  v_athlete_belt text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not (select private.has_perm('attestations', 'evaluate')) then
    raise exception 'Оцінювати атестацію та присвоювати пояси може лише Головний адмін.';
  end if;

  if p_outcome not in ('registered', 'passed', 'failed') then
    raise exception 'Invalid attestation outcome.';
  end if;

  select * into v_candidate
  from public.attestation_candidates
  where id = p_candidate_id
  for update;

  if not found then
    raise exception 'Запис кандидата не знайдено.';
  end if;

  v_belt_applied := v_candidate.belt_applied;

  select belt_rank into v_athlete_belt
  from public.athletes
  where id = v_candidate.athlete_id
  for update;

  if p_outcome = 'passed' and not v_candidate.belt_applied then
    update public.athletes
    set belt_rank = v_candidate.target_belt
    where id = v_candidate.athlete_id;
    v_athlete_belt := v_candidate.target_belt;
    v_belt_applied := true;
  elsif p_outcome <> 'passed' and v_candidate.belt_applied then
    if v_athlete_belt = v_candidate.target_belt then
      update public.athletes
      set belt_rank = v_candidate.current_belt
      where id = v_candidate.athlete_id;
      v_athlete_belt := v_candidate.current_belt;
    end if;
    v_belt_applied := false;
  end if;

  update public.attestation_candidates
  set outcome = p_outcome,
      belt_applied = v_belt_applied
  where id = p_candidate_id
  returning * into v_candidate;

  return jsonb_build_object(
    'candidate', to_jsonb(v_candidate),
    'athlete_belt_rank', v_athlete_belt
  );
end;
$$;

revoke all on function public.set_attestation_outcome(uuid, text) from public, anon;
grant execute on function public.set_attestation_outcome(uuid, text) to authenticated;

create or replace function public.remove_attestation_candidate(
  p_candidate_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_candidate public.attestation_candidates%rowtype;
  v_athlete_coach_id uuid;
  v_athlete_belt text;
  v_allowed boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  select * into v_candidate
  from public.attestation_candidates
  where id = p_candidate_id
  for update;

  if not found then
    raise exception 'Кандидата не знайдено.';
  end if;

  select coach_id, belt_rank
  into v_athlete_coach_id, v_athlete_belt
  from public.athletes
  where id = v_candidate.athlete_id
  for update;

  v_allowed := (select private.has_perm('attestations', 'evaluate'))
    or (
      (select private.has_perm('attestations', 'addCandidate'))
      and v_candidate.outcome = 'registered'
      and v_candidate.belt_applied = false
      and (
        (select private.perm_text('attestations', 'scope')) = 'all'
        or v_athlete_coach_id = (select private.current_coach_id())
      )
    );

  if not v_allowed then
    raise exception 'Недостатньо прав для видалення цього кандидата.';
  end if;

  if v_candidate.belt_applied and v_athlete_belt = v_candidate.target_belt then
    update public.athletes
    set belt_rank = v_candidate.current_belt
    where id = v_candidate.athlete_id;
    v_athlete_belt := v_candidate.current_belt;
  end if;

  delete from public.attestation_candidates
  where id = p_candidate_id;

  return jsonb_build_object(
    'athlete_id', v_candidate.athlete_id,
    'athlete_belt_rank', v_athlete_belt
  );
end;
$$;

revoke all on function public.remove_attestation_candidate(uuid) from public, anon;
grant execute on function public.remove_attestation_candidate(uuid) to authenticated;

-- ============================================================================
-- 8. public.season_rating_approvals
-- ============================================================================

create table public.season_rating_approvals (
  season text not null check (char_length(trim(season)) >= 4),
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  approved boolean not null default false,
  approved_at timestamptz not null default now(),
  approved_by text not null default '',
  primary key (season, athlete_id)
);

create index season_rating_approvals_athlete_id_idx on public.season_rating_approvals (athlete_id);

alter table public.season_rating_approvals enable row level security;

revoke all on public.season_rating_approvals from public, anon;
grant select, insert, update, delete on public.season_rating_approvals to authenticated;

create policy "Active users can view season rating approvals"
  on public.season_rating_approvals
  for select
  to authenticated
  using ((select private.is_active_user()));

create policy "Permitted users can insert season rating approvals"
  on public.season_rating_approvals
  for insert
  to authenticated
  with check ((select private.has_perm('season_best', 'approve')));

create policy "Permitted users can update season rating approvals"
  on public.season_rating_approvals
  for update
  to authenticated
  using ((select private.has_perm('season_best', 'approve')))
  with check ((select private.has_perm('season_best', 'approve')));

create policy "Permitted users can delete season rating approvals"
  on public.season_rating_approvals
  for delete
  to authenticated
  using ((select private.has_perm('season_best', 'approve')));

-- ============================================================================
-- 9. public.training_groups & join tables + atomic RPC
-- ============================================================================

create table public.training_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) >= 2),
  schedule text not null default '',
  gym_location text not null default '',
  age_category text not null default '',
  description text not null default '',
  session_price integer not null default 0 check (session_price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index training_groups_name_idx on public.training_groups (name);
create index training_groups_active_idx on public.training_groups (active);

create trigger trg_training_groups_updated_at
  before update on public.training_groups
  for each row execute function public.set_updated_at();

create table public.training_group_coaches (
  group_id uuid not null references public.training_groups (id) on delete cascade,
  coach_id uuid not null references public.coaches (id) on delete cascade,
  primary key (group_id, coach_id)
);

create index training_group_coaches_coach_id_idx on public.training_group_coaches (coach_id);

create table public.training_group_athletes (
  group_id uuid not null references public.training_groups (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  primary key (group_id, athlete_id)
);

create index training_group_athletes_athlete_id_idx on public.training_group_athletes (athlete_id);

create or replace function private.can_access_group(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_head_admin())
    or (
      (select private.has_perm('groups', null))
      and (
        (select private.perm_text('groups', 'groupsScope')) = 'all'
        or exists (
          select 1
          from public.training_group_coaches tgc
          where tgc.group_id = p_group_id
            and tgc.coach_id = (select private.current_coach_id())
        )
      )
    );
$$;

revoke all on function private.can_access_group(uuid) from public, anon;
grant execute on function private.can_access_group(uuid) to authenticated;

alter table public.training_groups enable row level security;
alter table public.training_group_coaches enable row level security;
alter table public.training_group_athletes enable row level security;

revoke all on public.training_groups from public, anon;
revoke all on public.training_group_coaches from public, anon;
revoke all on public.training_group_athletes from public, anon;

grant select, insert, update, delete on public.training_groups to authenticated;
grant select, insert, update, delete on public.training_group_coaches to authenticated;
grant select, insert, update, delete on public.training_group_athletes to authenticated;

create policy "Permitted users can view training groups"
  on public.training_groups
  for select
  to authenticated
  using ((select private.can_access_group(id)));

create policy "Permitted users can insert training groups"
  on public.training_groups
  for insert
  to authenticated
  with check ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can update training groups"
  on public.training_groups
  for update
  to authenticated
  using ((select private.has_perm('groups', 'manageGroups')))
  with check ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can delete training groups"
  on public.training_groups
  for delete
  to authenticated
  using ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can view group coaches"
  on public.training_group_coaches
  for select
  to authenticated
  using ((select private.can_access_group(group_id)));

create policy "Permitted users can insert group coaches"
  on public.training_group_coaches
  for insert
  to authenticated
  with check ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can update group coaches"
  on public.training_group_coaches
  for update
  to authenticated
  using ((select private.has_perm('groups', 'manageGroups')))
  with check ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can delete group coaches"
  on public.training_group_coaches
  for delete
  to authenticated
  using ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can view group athletes"
  on public.training_group_athletes
  for select
  to authenticated
  using ((select private.can_access_group(group_id)));

create policy "Permitted users can insert group athletes"
  on public.training_group_athletes
  for insert
  to authenticated
  with check ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can update group athletes"
  on public.training_group_athletes
  for update
  to authenticated
  using ((select private.has_perm('groups', 'manageGroups')))
  with check ((select private.has_perm('groups', 'manageGroups')));

create policy "Permitted users can delete group athletes"
  on public.training_group_athletes
  for delete
  to authenticated
  using ((select private.has_perm('groups', 'manageGroups')));

create or replace function public.save_training_group(
  p_group_id uuid,
  p_name text,
  p_coach_ids uuid[],
  p_athlete_ids uuid[],
  p_schedule text,
  p_gym_location text,
  p_age_category text,
  p_description text,
  p_session_price integer,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_valid_coaches uuid[];
  v_valid_athletes uuid[];
  v_group public.training_groups%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if not (select private.has_perm('groups', 'manageGroups')) then
    raise exception 'Недостатньо прав для керування групами.';
  end if;

  v_name := trim(coalesce(p_name, ''));
  if char_length(v_name) < 2 then
    raise exception 'Вкажіть назву групи.';
  end if;

  select coalesce(array_agg(distinct c.id), '{}'::uuid[])
  into v_valid_coaches
  from public.coaches c
  where c.id = any(coalesce(p_coach_ids, '{}'::uuid[]));

  if cardinality(v_valid_coaches) = 0 then
    raise exception 'Закріпіть хоча б одного тренера за групою.';
  end if;

  select coalesce(array_agg(distinct a.id), '{}'::uuid[])
  into v_valid_athletes
  from public.athletes a
  where a.id = any(coalesce(p_athlete_ids, '{}'::uuid[]));

  if p_group_id is null then
    insert into public.training_groups (
      name, schedule, gym_location, age_category, description, session_price, active
    )
    values (
      v_name,
      trim(coalesce(p_schedule, '')),
      trim(coalesce(p_gym_location, '')),
      trim(coalesce(p_age_category, '')),
      trim(coalesce(p_description, '')),
      greatest(0, coalesce(p_session_price, 0)),
      coalesce(p_active, true)
    )
    returning * into v_group;
  else
    update public.training_groups
    set name = v_name,
        schedule = trim(coalesce(p_schedule, '')),
        gym_location = trim(coalesce(p_gym_location, '')),
        age_category = trim(coalesce(p_age_category, '')),
        description = trim(coalesce(p_description, '')),
        session_price = greatest(0, coalesce(p_session_price, 0)),
        active = coalesce(p_active, true)
    where id = p_group_id
    returning * into v_group;

    if not found then
      raise exception 'Групу не знайдено.';
    end if;
  end if;

  delete from public.training_group_coaches where group_id = v_group.id;
  insert into public.training_group_coaches (group_id, coach_id)
  select v_group.id, unnest(v_valid_coaches);

  delete from public.training_group_athletes where group_id = v_group.id;
  if cardinality(v_valid_athletes) > 0 then
    insert into public.training_group_athletes (group_id, athlete_id)
    select v_group.id, unnest(v_valid_athletes);
  end if;

  return jsonb_build_object(
    'id', v_group.id,
    'name', v_group.name,
    'schedule', v_group.schedule,
    'gym_location', v_group.gym_location,
    'age_category', v_group.age_category,
    'description', v_group.description,
    'session_price', v_group.session_price,
    'active', v_group.active,
    'coach_ids', to_jsonb(v_valid_coaches),
    'athlete_ids', to_jsonb(v_valid_athletes)
  );
end;
$$;

revoke all on function public.save_training_group(
  uuid, text, uuid[], uuid[], text, text, text, text, integer, boolean
) from public, anon;
grant execute on function public.save_training_group(
  uuid, text, uuid[], uuid[], text, text, text, text, integer, boolean
) to authenticated;

-- ============================================================================
-- 10. public.attendance_sessions, attendance_records, monthly_athlete_amounts
-- ============================================================================

create table public.attendance_sessions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.training_groups (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  slot_number integer not null check (slot_number >= 1),
  date text not null default '' check (date = '' or date ~ '^\d{4}-\d{2}-\d{2}$'),
  topic text not null default '',
  marked_by_user_id uuid null references public.user_profiles (id) on delete set null,
  marked_by_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attendance_sessions_group_month_slot_unique unique (group_id, month, slot_number)
);

create index attendance_sessions_group_month_idx on public.attendance_sessions (group_id, month);
create index attendance_sessions_marked_by_user_id_idx
  on public.attendance_sessions (marked_by_user_id)
  where marked_by_user_id is not null;

create trigger trg_attendance_sessions_updated_at
  before update on public.attendance_sessions
  for each row execute function public.set_updated_at();

create table public.attendance_records (
  session_id uuid not null references public.attendance_sessions (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  status text not null check (status in ('present', 'late', 'excused', 'absent')),
  note text not null default '',
  primary key (session_id, athlete_id)
);

create index attendance_records_athlete_id_idx on public.attendance_records (athlete_id);

create table public.monthly_athlete_amounts (
  group_id uuid not null references public.training_groups (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  amount integer not null check (amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (group_id, month, athlete_id)
);

create index monthly_athlete_amounts_athlete_id_idx on public.monthly_athlete_amounts (athlete_id);

create trigger trg_monthly_athlete_amounts_updated_at
  before update on public.monthly_athlete_amounts
  for each row execute function public.set_updated_at();

alter table public.attendance_sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.monthly_athlete_amounts enable row level security;

revoke all on public.attendance_sessions from public, anon;
revoke all on public.attendance_records from public, anon;
revoke all on public.monthly_athlete_amounts from public, anon;

grant select, insert, update, delete on public.attendance_sessions to authenticated;
grant select, insert, update, delete on public.attendance_records to authenticated;
grant select, insert, update, delete on public.monthly_athlete_amounts to authenticated;

-- attendance_sessions policies
create policy "Permitted users can view attendance sessions"
  on public.attendance_sessions
  for select
  to authenticated
  using ((select private.can_access_group(group_id)));

create policy "Permitted users can insert attendance sessions"
  on public.attendance_sessions
  for insert
  to authenticated
  with check (
    (select private.can_access_group(group_id))
    and (select private.can_mark_attendance_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
  );

create policy "Permitted users can update attendance sessions"
  on public.attendance_sessions
  for update
  to authenticated
  using (
    (select private.can_access_group(group_id))
    and (select private.can_mark_attendance_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
  )
  with check (
    (select private.can_access_group(group_id))
    and (select private.can_mark_attendance_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
  );

create policy "Permitted users can delete attendance sessions"
  on public.attendance_sessions
  for delete
  to authenticated
  using (
    (select private.can_access_group(group_id))
    and (select private.can_mark_attendance_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
  );

-- attendance_records policies
create policy "Permitted users can view attendance records"
  on public.attendance_records
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.attendance_sessions s
      where s.id = session_id
        and private.can_access_group(s.group_id)
    )
  );

create policy "Permitted users can insert attendance records"
  on public.attendance_records
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.attendance_sessions s
      join public.training_groups g on g.id = s.group_id
      where s.id = session_id
        and g.active = true
        and private.can_access_group(s.group_id)
        and private.can_mark_attendance_month(s.month)
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  );

create policy "Permitted users can update attendance records"
  on public.attendance_records
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.attendance_sessions s
      join public.training_groups g on g.id = s.group_id
      where s.id = session_id
        and g.active = true
        and private.can_access_group(s.group_id)
        and private.can_mark_attendance_month(s.month)
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  )
  with check (
    exists (
      select 1
      from public.attendance_sessions s
      join public.training_groups g on g.id = s.group_id
      where s.id = session_id
        and g.active = true
        and private.can_access_group(s.group_id)
        and private.can_mark_attendance_month(s.month)
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  );

create policy "Permitted users can delete attendance records"
  on public.attendance_records
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.attendance_sessions s
      join public.training_groups g on g.id = s.group_id
      where s.id = session_id
        and g.active = true
        and private.can_access_group(s.group_id)
        and private.can_mark_attendance_month(s.month)
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  );

-- monthly_athlete_amounts policies
create policy "Permitted users can view monthly amounts"
  on public.monthly_athlete_amounts
  for select
  to authenticated
  using ((select private.can_access_group(group_id)));

create policy "Permitted users can insert monthly amounts"
  on public.monthly_athlete_amounts
  for insert
  to authenticated
  with check (
    (select private.can_access_group(group_id))
    and (select private.can_edit_amount_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  );

create policy "Permitted users can update monthly amounts"
  on public.monthly_athlete_amounts
  for update
  to authenticated
  using (
    (select private.can_access_group(group_id))
    and (select private.can_edit_amount_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  )
  with check (
    (select private.can_access_group(group_id))
    and (select private.can_edit_amount_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  );

create policy "Permitted users can delete monthly amounts"
  on public.monthly_athlete_amounts
  for delete
  to authenticated
  using (
    (select private.can_access_group(group_id))
    and (select private.can_edit_amount_month(month))
    and exists (
      select 1
      from public.training_groups g
      where g.id = group_id
        and g.active = true
    )
    and (
      (select private.is_head_admin())
      or (select private.perm_text('groups', 'studentsScope')) = 'all'
      or exists (
        select 1
        from public.athletes a
        where a.id = athlete_id
          and a.coach_id = (select private.current_coach_id())
      )
    )
  );
