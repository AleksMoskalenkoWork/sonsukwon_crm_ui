import { expect, Page } from '@playwright/test';

export const SUPABASE_ORIGIN = 'https://tnuxernjjpxbuesvlbxd.supabase.co';
export const E2E_ADMIN_EMAIL = 'admin@sonsukwon.ua';
export const E2E_ADMIN_PASSWORD = 'e2e-test-password';

const ADMIN_USER_ID = 'admin-e2e-uuid';

export interface MockCoachRow {
  readonly id: string;
  readonly full_name: string;
  readonly belt_rank: string;
  readonly experience_years: number;
  readonly specialization: string;
  readonly bio: string;
  readonly phone: string;
  readonly gym_location: string;
  readonly active: boolean;
}

interface MockAuthUser {
  readonly id: string;
  readonly aud: string;
  readonly role: string;
  readonly email: string;
  readonly email_confirmed_at: string;
  readonly phone: string;
  readonly app_metadata: {
    readonly provider: string;
    readonly providers: readonly string[];
    readonly role: string;
  };
  readonly user_metadata: {
    readonly full_name: string;
    readonly title: string;
  };
  readonly created_at: string;
  readonly updated_at: string;
}

interface MockUserProfileRow {
  readonly id: string;
  readonly email: string;
  readonly full_name: string;
  readonly title: string;
  readonly is_head_admin: boolean;
  readonly coach_id: string | null;
  readonly role_model_id: string | null;
  readonly active: boolean;
}

type DbRow = Record<string, unknown>;

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function buildMockAccessToken(expUnix: number): string {
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = toBase64Url(
    JSON.stringify({
      sub: ADMIN_USER_ID,
      email: E2E_ADMIN_EMAIL,
      aud: 'authenticated',
      role: 'authenticated',
      iat: expUnix - 3600,
      exp: expUnix,
    }),
  );
  return `${header}.${payload}.e2e-signature`;
}

function buildMockUser(): MockAuthUser {
  const now = new Date().toISOString();
  return {
    id: ADMIN_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: E2E_ADMIN_EMAIL,
    email_confirmed_at: now,
    phone: '',
    app_metadata: { provider: 'email', providers: ['email'], role: 'head_admin' },
    user_metadata: { full_name: 'Сергій Герасименко', title: 'Головний адмін · V Дан' },
    created_at: now,
    updated_at: now,
  };
}

function buildMockAdminProfile(): MockUserProfileRow {
  return {
    id: ADMIN_USER_ID,
    email: E2E_ADMIN_EMAIL,
    full_name: 'Сергій Герасименко',
    title: 'Головний адмін · V Дан',
    is_head_admin: true,
    coach_id: null,
    role_model_id: null,
    active: true,
  };
}

function buildDefaultRoleModels(): DbRow[] {
  return [
    {
      id: 'role-coach-default',
      name: 'Тренер (базовий)',
      description:
        'Бачить лише власні групи та власних учнів, проставляє присутність тільки за поточний місяць. Доступ до інших модулів вимкнено.',
      system_default: true,
      permissions: {
        dashboard: { enabled: false, scope: 'own' },
        athletes: {
          enabled: false,
          scope: 'own',
          create: true,
          edit: true,
          changeBelt: false,
          reassignCoach: false,
          delete: false,
        },
        groups: {
          enabled: true,
          groupsScope: 'own',
          studentsScope: 'own',
          markAttendance: true,
          attendancePeriod: 'current_month',
          editAmounts: false,
          manageGroups: false,
          viewReport: false,
        },
        coaches: { enabled: false, viewRatings: true, viewProfiles: true, manage: false },
        competitions: { enabled: false, manage: false, manageResults: false },
        applications: {
          enabled: false,
          scope: 'own',
          submit: true,
          withdraw: true,
          approve: false,
        },
        attestations: {
          enabled: false,
          scope: 'own',
          manageSessions: false,
          addCandidate: true,
          evaluate: false,
        },
        ratings: { enabled: false, scope: 'own' },
        season_best: { enabled: false, approve: false },
      },
    },
    {
      id: 'role-senior-coach',
      name: 'Старший тренер',
      description:
        'Доступ до основних робочих модулів, усіх груп і відміток за будь-який місяць, перегляд звітів (без керування доступами та зміною поясів).',
      system_default: false,
      permissions: {
        dashboard: { enabled: true, scope: 'all' },
        athletes: {
          enabled: true,
          scope: 'all',
          create: true,
          edit: true,
          changeBelt: false,
          reassignCoach: false,
          delete: false,
        },
        groups: {
          enabled: true,
          groupsScope: 'all',
          studentsScope: 'all',
          markAttendance: true,
          attendancePeriod: 'any_month',
          editAmounts: true,
          manageGroups: false,
          viewReport: true,
        },
        coaches: { enabled: false, viewRatings: true, viewProfiles: true, manage: false },
        competitions: { enabled: true, manage: false, manageResults: false },
        applications: {
          enabled: true,
          scope: 'all',
          submit: true,
          withdraw: true,
          approve: false,
        },
        attestations: {
          enabled: true,
          scope: 'all',
          manageSessions: false,
          addCandidate: true,
          evaluate: false,
        },
        ratings: { enabled: true, scope: 'all' },
        season_best: { enabled: true, approve: false },
      },
    },
  ];
}

export interface SupabaseMockOptions {
  readonly failCoachesLoadOnce?: boolean;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      out[key] = val;
    }
    return out;
  }
  return {};
}

function parseEqFilters(url: URL): { readonly col: string; readonly value: string }[] {
  const filters: { col: string; value: string }[] = [];
  for (const [key, raw] of url.searchParams.entries()) {
    if (
      key === 'select' ||
      key === 'order' ||
      key === 'on_conflict' ||
      key === 'columns' ||
      key === 'limit' ||
      key === 'offset'
    ) {
      continue;
    }
    if (raw.startsWith('eq.')) {
      filters.push({ col: key, value: raw.slice(3) });
    }
  }
  return filters;
}

function matchesFilters(row: DbRow, filters: readonly { col: string; value: string }[]): boolean {
  return filters.every((f) => String(row[f.col] ?? '') === f.value);
}

function parseInFilter(raw: string | null): string[] | null {
  if (!raw || !raw.startsWith('in.(') || !raw.endsWith(')')) {
    return null;
  }
  return raw
    .slice(4, -1)
    .split(',')
    .map((item) => item.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);
}

export async function setupSupabaseMock(
  page: Page,
  initialCoaches: readonly MockCoachRow[] = [],
  options: SupabaseMockOptions = {},
): Promise<void> {
  let coaches: MockCoachRow[] = initialCoaches.map((c) => ({ ...c }));
  let profiles: MockUserProfileRow[] = [buildMockAdminProfile()];
  let roleModels: DbRow[] = buildDefaultRoleModels();
  let athletes: DbRow[] = [];
  let competitions: DbRow[] = [];
  let results: DbRow[] = [];
  let applications: DbRow[] = [];
  let attestationSessions: DbRow[] = [];
  let attestationCandidates: DbRow[] = [];
  let seasonApprovals: DbRow[] = [];
  let trainingGroups: DbRow[] = [];
  let groupCoaches: DbRow[] = [];
  let groupAthletes: DbRow[] = [];
  let attendanceSessions: DbRow[] = [];
  let attendanceRecords: DbRow[] = [];
  let monthlyAmounts: DbRow[] = [];

  let seq = coaches.length;
  let remainingCoachLoadFailures = options.failCoachesLoadOnce ? 1 : 0;

  await page.route(`${SUPABASE_ORIGIN}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const accept = request.headers()['accept'] ?? '';
    const wantsObject = accept.includes('application/vnd.pgrst.object+json');
    const jsonHeaders = {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
    };

    const respondJson = async (status: number, payload: unknown): Promise<void> => {
      await route.fulfill({
        status,
        headers: jsonHeaders,
        body: JSON.stringify(payload),
      });
    };

    if (method === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
        },
      });
      return;
    }

    // Auth endpoints
    if (url.pathname.startsWith('/auth/v1/token') && method === 'POST') {
      const body = asRecord(request.postDataJSON());
      const email =
        typeof body['email'] === 'string' ? body['email'].trim().toLowerCase() : undefined;
      const password = typeof body['password'] === 'string' ? body['password'] : undefined;
      if (email === E2E_ADMIN_EMAIL && password === E2E_ADMIN_PASSWORD) {
        const expUnix = Math.floor(Date.now() / 1000) + 3600;
        await respondJson(200, {
          access_token: buildMockAccessToken(expUnix),
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: expUnix,
          refresh_token: 'e2e-refresh-token',
          user: buildMockUser(),
        });
        return;
      }
      await respondJson(400, {
        error: 'invalid_grant',
        error_description: 'Invalid login credentials',
      });
      return;
    }

    if (url.pathname.startsWith('/auth/v1/logout')) {
      await route.fulfill({
        status: 204,
        headers: { 'access-control-allow-origin': '*' },
      });
      return;
    }

    if (url.pathname.startsWith('/auth/v1/user') && method === 'GET') {
      const admin = profiles.find((p) => p.id === ADMIN_USER_ID) ?? buildMockAdminProfile();
      await respondJson(200, {
        ...buildMockUser(),
        user_metadata: { full_name: admin.full_name, title: admin.title },
      });
      return;
    }

    if (url.pathname.startsWith('/auth/v1/user') && (method === 'PUT' || method === 'PATCH')) {
      const admin = profiles.find((p) => p.id === ADMIN_USER_ID) ?? buildMockAdminProfile();
      const body = asRecord(request.postDataJSON());
      const userData = asRecord(body['data']);
      await respondJson(200, {
        ...buildMockUser(),
        user_metadata: {
          full_name:
            typeof userData['full_name'] === 'string' ? userData['full_name'] : admin.full_name,
          title: typeof userData['title'] === 'string' ? userData['title'] : admin.title,
        },
      });
      return;
    }

    // Edge Function: manage-users
    if (url.pathname === '/functions/v1/manage-users' && method === 'POST') {
      const body = asRecord(request.postDataJSON());
      const action = String(body['action'] ?? '');
      if (action === 'create') {
        const created: MockUserProfileRow = {
          id: `user-e2e-${++seq}`,
          email: String(body['email'] ?? '').toLowerCase(),
          full_name: String(body['name'] ?? ''),
          title: String(body['title'] ?? 'Співробітник'),
          is_head_admin: false,
          coach_id: typeof body['coachId'] === 'string' ? body['coachId'] : null,
          role_model_id: typeof body['roleModelId'] === 'string' ? body['roleModelId'] : null,
          active: body['active'] !== false,
        };
        profiles = [...profiles, created];
        await respondJson(201, { profile: created });
        return;
      }
      if (action === 'update') {
        const userId = String(body['userId'] ?? '');
        const existing = profiles.find((p) => p.id === userId);
        if (!existing) {
          await respondJson(404, { error: 'Користувача не знайдено.' });
          return;
        }
        const updated: MockUserProfileRow = {
          ...existing,
          email: String(body['email'] ?? existing.email).toLowerCase(),
          full_name: String(body['name'] ?? existing.full_name),
          title: String(body['title'] ?? existing.title),
          coach_id: 'coachId' in body ? (body['coachId'] as string | null) : existing.coach_id,
          role_model_id:
            typeof body['roleModelId'] === 'string' ? body['roleModelId'] : existing.role_model_id,
          active: body['active'] !== false,
        };
        profiles = profiles.map((p) => (p.id === userId ? updated : p));
        await respondJson(200, { profile: updated });
        return;
      }
      if (action === 'delete') {
        const userId = String(body['userId'] ?? '');
        profiles = profiles.filter((p) => p.id !== userId);
        await respondJson(200, { ok: true });
        return;
      }
      await respondJson(400, { error: 'Невідома дія.' });
      return;
    }

    // RPC endpoints
    if (url.pathname === '/rest/v1/rpc/set_attestation_outcome' && method === 'POST') {
      const body = asRecord(request.postDataJSON());
      const candidateId = String(body['p_candidate_id'] ?? '');
      const outcome = String(body['p_outcome'] ?? 'registered');
      const cand = attestationCandidates.find((c) => String(c['id']) === candidateId);
      if (!cand) {
        await respondJson(404, { message: 'Запис кандидата не знайдено.' });
        return;
      }
      const athlete = athletes.find((a) => String(a['id']) === String(cand['athlete_id']));
      let beltApplied = Boolean(cand['belt_applied']);
      let athleteBelt = String(athlete?.['belt_rank'] ?? cand['current_belt']);
      if (outcome === 'passed' && !beltApplied) {
        athleteBelt = String(cand['target_belt']);
        beltApplied = true;
      } else if (outcome !== 'passed' && beltApplied) {
        if (athleteBelt === String(cand['target_belt'])) {
          athleteBelt = String(cand['current_belt']);
        }
        beltApplied = false;
      }
      const updatedCand: DbRow = { ...cand, outcome, belt_applied: beltApplied };
      attestationCandidates = attestationCandidates.map((c) =>
        String(c['id']) === candidateId ? updatedCand : c,
      );
      if (athlete) {
        athletes = athletes.map((a) =>
          String(a['id']) === String(athlete['id']) ? { ...a, belt_rank: athleteBelt } : a,
        );
      }
      await respondJson(200, { candidate: updatedCand, athlete_belt_rank: athleteBelt });
      return;
    }

    if (url.pathname === '/rest/v1/rpc/remove_attestation_candidate' && method === 'POST') {
      const body = asRecord(request.postDataJSON());
      const candidateId = String(body['p_candidate_id'] ?? '');
      const cand = attestationCandidates.find((c) => String(c['id']) === candidateId);
      if (!cand) {
        await respondJson(404, { message: 'Кандидата не знайдено.' });
        return;
      }
      const athlete = athletes.find((a) => String(a['id']) === String(cand['athlete_id']));
      let athleteBelt = String(athlete?.['belt_rank'] ?? cand['current_belt']);
      if (cand['belt_applied'] && athleteBelt === String(cand['target_belt'])) {
        athleteBelt = String(cand['current_belt']);
        if (athlete) {
          athletes = athletes.map((a) =>
            String(a['id']) === String(athlete['id']) ? { ...a, belt_rank: athleteBelt } : a,
          );
        }
      }
      attestationCandidates = attestationCandidates.filter((c) => String(c['id']) !== candidateId);
      await respondJson(200, { athlete_id: cand['athlete_id'], athlete_belt_rank: athleteBelt });
      return;
    }

    if (url.pathname === '/rest/v1/rpc/save_training_group' && method === 'POST') {
      const body = asRecord(request.postDataJSON());
      const rawGroupId = body['p_group_id'];
      const groupId =
        typeof rawGroupId === 'string' && rawGroupId ? rawGroupId : `grp-e2e-${++seq}`;
      const coachIds = Array.isArray(body['p_coach_ids'])
        ? body['p_coach_ids'].map((id) => String(id))
        : [];
      const athleteIds = Array.isArray(body['p_athlete_ids'])
        ? body['p_athlete_ids'].map((id) => String(id))
        : [];
      const row: DbRow = {
        id: groupId,
        name: String(body['p_name'] ?? '').trim(),
        schedule: String(body['p_schedule'] ?? '').trim(),
        gym_location: String(body['p_gym_location'] ?? '').trim(),
        age_category: String(body['p_age_category'] ?? '').trim(),
        description: String(body['p_description'] ?? '').trim(),
        session_price: Number(body['p_session_price'] ?? 0),
        active: body['p_active'] !== false,
      };
      const exists = trainingGroups.some((g) => String(g['id']) === groupId);
      trainingGroups = exists
        ? trainingGroups.map((g) => (String(g['id']) === groupId ? row : g))
        : [...trainingGroups, row];
      groupCoaches = [
        ...groupCoaches.filter((gc) => String(gc['group_id']) !== groupId),
        ...coachIds.map((coachId) => ({ group_id: groupId, coach_id: coachId })),
      ];
      groupAthletes = [
        ...groupAthletes.filter((ga) => String(ga['group_id']) !== groupId),
        ...athleteIds.map((athleteId) => ({ group_id: groupId, athlete_id: athleteId })),
      ];
      await respondJson(200, { ...row, coach_ids: coachIds, athlete_ids: athleteIds });
      return;
    }

    // REST: user_profiles
    if (url.pathname.startsWith('/rest/v1/user_profiles')) {
      const filters = parseEqFilters(url);
      if (method === 'GET') {
        const matched = profiles.filter((p) =>
          filters.every((f) => String((p as unknown as DbRow)[f.col] ?? '') === f.value),
        );
        await respondJson(200, wantsObject ? (matched[0] ?? null) : matched);
        return;
      }
      if (method === 'PATCH') {
        const raw = asRecord(request.postDataJSON());
        const targetId = filters.find((f) => f.col === 'id')?.value ?? ADMIN_USER_ID;
        const existing = profiles.find((p) => p.id === targetId);
        if (!existing) {
          await respondJson(404, { message: 'Not found' });
          return;
        }
        const updated: MockUserProfileRow = {
          ...existing,
          full_name: raw['full_name'] !== undefined ? String(raw['full_name']) : existing.full_name,
          title: raw['title'] !== undefined ? String(raw['title']) : existing.title,
          role_model_id:
            'role_model_id' in raw
              ? (raw['role_model_id'] as string | null)
              : existing.role_model_id,
          active: raw['active'] !== undefined ? Boolean(raw['active']) : existing.active,
        };
        profiles = profiles.map((p) => (p.id === targetId ? updated : p));
        await respondJson(200, wantsObject ? updated : [updated]);
        return;
      }
    }

    // REST: role_models
    if (url.pathname.startsWith('/rest/v1/role_models')) {
      const filters = parseEqFilters(url);
      if (method === 'GET') {
        const matched = roleModels.filter((r) => matchesFilters(r, filters));
        await respondJson(200, wantsObject ? (matched[0] ?? null) : matched);
        return;
      }
      if (method === 'POST') {
        const raw = asRecord(request.postDataJSON());
        const created: DbRow = {
          id: `role-e2e-${++seq}`,
          name: String(raw['name'] ?? ''),
          description: String(raw['description'] ?? ''),
          system_default: Boolean(raw['system_default']),
          permissions: raw['permissions'],
        };
        roleModels = [...roleModels, created];
        await respondJson(201, wantsObject ? created : [created]);
        return;
      }
      if (method === 'PATCH') {
        const raw = asRecord(request.postDataJSON());
        const updatedRows: DbRow[] = [];
        roleModels = roleModels.map((r) => {
          if (matchesFilters(r, filters)) {
            const next = { ...r, ...raw };
            updatedRows.push(next);
            return next;
          }
          return r;
        });
        await respondJson(200, wantsObject ? (updatedRows[0] ?? null) : updatedRows);
        return;
      }
      if (method === 'DELETE') {
        roleModels = roleModels.filter((r) => !matchesFilters(r, filters));
        await route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
        return;
      }
    }

    // REST: coaches
    if (url.pathname.startsWith('/rest/v1/coaches')) {
      const idFilter = url.searchParams.get('id');
      const targetId = idFilter?.startsWith('eq.') ? idFilter.slice(3) : null;

      if (method === 'GET') {
        if (remainingCoachLoadFailures > 0) {
          remainingCoachLoadFailures -= 1;
          await respondJson(500, { message: 'Помилка підключення до бази даних' });
          return;
        }
        const sorted = [...coaches].sort((a, b) => a.full_name.localeCompare(b.full_name, 'uk'));
        const payload = wantsObject
          ? targetId
            ? (sorted.find((c) => c.id === targetId) ?? null)
            : (sorted[0] ?? null)
          : sorted;
        await respondJson(200, payload);
        return;
      }

      if (method === 'POST') {
        const raw = asRecord(request.postDataJSON());
        const created: MockCoachRow = {
          id: `coach-e2e-${++seq}`,
          full_name: String(raw['full_name'] ?? ''),
          belt_rank: String(raw['belt_rank'] ?? '1_dan'),
          experience_years: Number(raw['experience_years'] ?? 0),
          specialization: String(raw['specialization'] ?? ''),
          bio: String(raw['bio'] ?? ''),
          phone: String(raw['phone'] ?? ''),
          gym_location: String(raw['gym_location'] ?? ''),
          active: raw['active'] !== false,
        };
        coaches = [...coaches, created];
        await respondJson(201, wantsObject ? created : [created]);
        return;
      }

      if (method === 'PATCH' && targetId) {
        const raw = asRecord(request.postDataJSON());
        const existing = coaches.find((c) => c.id === targetId);
        if (!existing) {
          await respondJson(404, { message: 'Not found' });
          return;
        }
        const updated: MockCoachRow = {
          id: existing.id,
          full_name: raw['full_name'] !== undefined ? String(raw['full_name']) : existing.full_name,
          belt_rank: raw['belt_rank'] !== undefined ? String(raw['belt_rank']) : existing.belt_rank,
          experience_years:
            raw['experience_years'] !== undefined
              ? Number(raw['experience_years'])
              : existing.experience_years,
          specialization:
            raw['specialization'] !== undefined
              ? String(raw['specialization'])
              : existing.specialization,
          bio: raw['bio'] !== undefined ? String(raw['bio']) : existing.bio,
          phone: raw['phone'] !== undefined ? String(raw['phone']) : existing.phone,
          gym_location:
            raw['gym_location'] !== undefined ? String(raw['gym_location']) : existing.gym_location,
          active: raw['active'] !== undefined ? Boolean(raw['active']) : existing.active,
        };
        coaches = coaches.map((c) => (c.id === targetId ? updated : c));
        await respondJson(200, wantsObject ? updated : [updated]);
        return;
      }

      if (method === 'DELETE' && targetId) {
        coaches = coaches.filter((c) => c.id !== targetId);
        await route.fulfill({
          status: 204,
          headers: { 'access-control-allow-origin': '*' },
        });
        return;
      }
    }

    // Generic handler for CRM tables
    const handleSimpleTable = async (
      tablePrefix: string,
      getList: () => DbRow[],
      setList: (next: DbRow[]) => void,
      options?: {
        readonly conflictKeys?: readonly string[];
        readonly onDelete?: (removed: readonly DbRow[]) => void;
        readonly decorate?: (row: DbRow) => DbRow;
      },
    ): Promise<boolean> => {
      if (!url.pathname.startsWith(`/rest/v1/${tablePrefix}`)) {
        return false;
      }
      const filters = parseEqFilters(url);
      const athleteIn = parseInFilter(url.searchParams.get('athlete_id'));
      const rowMatches = (row: DbRow) =>
        matchesFilters(row, filters) &&
        (athleteIn === null || athleteIn.includes(String(row['athlete_id'] ?? '')));

      if (method === 'GET') {
        const matched = getList()
          .filter(rowMatches)
          .map((r) => (options?.decorate ? options.decorate(r) : r));
        await respondJson(200, wantsObject ? (matched[0] ?? null) : matched);
        return true;
      }

      if (method === 'POST') {
        const parsed = request.postDataJSON();
        const items = Array.isArray(parsed) ? parsed.map(asRecord) : [asRecord(parsed)];
        const now = new Date().toISOString();
        const current = [...getList()];
        const saved: DbRow[] = [];
        for (const item of items) {
          const conflictKeys = options?.conflictKeys ?? [];
          const existingIdx =
            conflictKeys.length > 0
              ? current.findIndex((r) =>
                  conflictKeys.every((k) => String(r[k] ?? '') === String(item[k] ?? '')),
                )
              : -1;
          if (existingIdx >= 0) {
            const next = { ...current[existingIdx]!, ...item, updated_at: now };
            current[existingIdx] = next;
            saved.push(next);
          } else {
            const next: DbRow = {
              id:
                typeof item['id'] === 'string' && item['id']
                  ? item['id']
                  : `${tablePrefix}-e2e-${++seq}`,
              created_at: now,
              updated_at: now,
              ...item,
            };
            current.push(next);
            saved.push(next);
          }
        }
        setList(current);
        const decorated = saved.map((r) => (options?.decorate ? options.decorate(r) : r));
        await respondJson(201, wantsObject ? (decorated[0] ?? null) : decorated);
        return true;
      }

      if (method === 'PATCH') {
        const raw = asRecord(request.postDataJSON());
        const now = new Date().toISOString();
        const updated: DbRow[] = [];
        setList(
          getList().map((row) => {
            if (rowMatches(row)) {
              const next = { ...row, ...raw, updated_at: now };
              updated.push(next);
              return next;
            }
            return row;
          }),
        );
        const decorated = updated.map((r) => (options?.decorate ? options.decorate(r) : r));
        await respondJson(200, wantsObject ? (decorated[0] ?? null) : decorated);
        return true;
      }

      if (method === 'DELETE') {
        const current = getList();
        const removed = current.filter(rowMatches);
        setList(current.filter((row) => !rowMatches(row)));
        options?.onDelete?.(removed);
        await route.fulfill({
          status: 204,
          headers: { 'access-control-allow-origin': '*' },
        });
        return true;
      }

      return false;
    };

    if (
      await handleSimpleTable(
        'athletes',
        () => athletes,
        (next) => {
          athletes = next;
        },
        {
          onDelete: (removed) => {
            const ids = new Set(removed.map((r) => String(r['id'])));
            results = results.filter((r) => !ids.has(String(r['athlete_id'])));
            applications = applications.filter((a) => !ids.has(String(a['athlete_id'])));
            attestationCandidates = attestationCandidates.filter(
              (c) => !ids.has(String(c['athlete_id'])),
            );
            seasonApprovals = seasonApprovals.filter((s) => !ids.has(String(s['athlete_id'])));
            groupAthletes = groupAthletes.filter((ga) => !ids.has(String(ga['athlete_id'])));
            attendanceRecords = attendanceRecords.filter(
              (ar) => !ids.has(String(ar['athlete_id'])),
            );
            monthlyAmounts = monthlyAmounts.filter((m) => !ids.has(String(m['athlete_id'])));
          },
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'competitions',
        () => competitions,
        (next) => {
          competitions = next;
        },
        {
          onDelete: (removed) => {
            const ids = new Set(removed.map((r) => String(r['id'])));
            results = results.filter((r) => !ids.has(String(r['competition_id'])));
            applications = applications.filter((a) => !ids.has(String(a['competition_id'])));
          },
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'competition_results',
        () => results,
        (next) => {
          results = next;
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'tournament_applications',
        () => applications,
        (next) => {
          applications = next;
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'attestation_sessions',
        () => attestationSessions,
        (next) => {
          attestationSessions = next;
        },
        {
          onDelete: (removed) => {
            const ids = new Set(removed.map((r) => String(r['id'])));
            attestationCandidates = attestationCandidates.filter(
              (c) => !ids.has(String(c['session_id'])),
            );
          },
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'attestation_candidates',
        () => attestationCandidates,
        (next) => {
          attestationCandidates = next;
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'season_rating_approvals',
        () => seasonApprovals,
        (next) => {
          seasonApprovals = next;
        },
        { conflictKeys: ['season', 'athlete_id'] },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'training_groups',
        () => trainingGroups,
        (next) => {
          trainingGroups = next;
        },
        {
          decorate: (row) => ({
            ...row,
            training_group_coaches: groupCoaches
              .filter((gc) => String(gc['group_id']) === String(row['id']))
              .map((gc) => ({ coach_id: gc['coach_id'] })),
            training_group_athletes: groupAthletes
              .filter((ga) => String(ga['group_id']) === String(row['id']))
              .map((ga) => ({ athlete_id: ga['athlete_id'] })),
          }),
          onDelete: (removed) => {
            const ids = new Set(removed.map((r) => String(r['id'])));
            groupCoaches = groupCoaches.filter((gc) => !ids.has(String(gc['group_id'])));
            groupAthletes = groupAthletes.filter((ga) => !ids.has(String(ga['group_id'])));
            const removedSessionIds = new Set(
              attendanceSessions
                .filter((s) => ids.has(String(s['group_id'])))
                .map((s) => String(s['id'])),
            );
            attendanceSessions = attendanceSessions.filter((s) => !ids.has(String(s['group_id'])));
            attendanceRecords = attendanceRecords.filter(
              (r) => !removedSessionIds.has(String(r['session_id'])),
            );
            monthlyAmounts = monthlyAmounts.filter((m) => !ids.has(String(m['group_id'])));
          },
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'attendance_sessions',
        () => attendanceSessions,
        (next) => {
          attendanceSessions = next;
        },
        {
          decorate: (row) => ({
            ...row,
            attendance_records: attendanceRecords
              .filter((ar) => String(ar['session_id']) === String(row['id']))
              .map((ar) => ({
                athlete_id: ar['athlete_id'],
                status: ar['status'],
                note: ar['note'],
              })),
          }),
          onDelete: (removed) => {
            const ids = new Set(removed.map((r) => String(r['id'])));
            attendanceRecords = attendanceRecords.filter(
              (ar) => !ids.has(String(ar['session_id'])),
            );
          },
        },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'attendance_records',
        () => attendanceRecords,
        (next) => {
          attendanceRecords = next;
        },
        { conflictKeys: ['session_id', 'athlete_id'] },
      )
    ) {
      return;
    }

    if (
      await handleSimpleTable(
        'monthly_athlete_amounts',
        () => monthlyAmounts,
        (next) => {
          monthlyAmounts = next;
        },
        { conflictKeys: ['group_id', 'month', 'athlete_id'] },
      )
    ) {
      return;
    }

    await respondJson(200, []);
  });
}

export async function loginAsHeadAdmin(
  page: Page,
  expectedUrl: RegExp = /\/dashboard$/,
): Promise<void> {
  if (!page.url().includes('/login')) {
    await page.goto('/login');
  }
  await page.getByLabel('Email').fill(E2E_ADMIN_EMAIL);
  await page.getByLabel('Пароль', { exact: true }).fill(E2E_ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Увійти' }).click();
  await expect(page).toHaveURL(expectedUrl);
}
