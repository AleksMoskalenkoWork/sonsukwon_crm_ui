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

function buildMockProfile(): MockUserProfileRow {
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

export async function setupSupabaseMock(
  page: Page,
  initialCoaches: readonly MockCoachRow[] = [],
  options: SupabaseMockOptions = {},
): Promise<void> {
  let coaches: MockCoachRow[] = initialCoaches.map((c) => ({ ...c }));
  let seq = coaches.length;
  let profile = buildMockProfile();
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
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify({
            access_token: buildMockAccessToken(expUnix),
            token_type: 'bearer',
            expires_in: 3600,
            expires_at: expUnix,
            refresh_token: 'e2e-refresh-token',
            user: buildMockUser(),
          }),
        });
        return;
      }
      await route.fulfill({
        status: 400,
        headers: jsonHeaders,
        body: JSON.stringify({
          error: 'invalid_grant',
          error_description: 'Invalid login credentials',
        }),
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
      await route.fulfill({
        status: 200,
        headers: jsonHeaders,
        body: JSON.stringify({
          ...buildMockUser(),
          user_metadata: { full_name: profile.full_name, title: profile.title },
        }),
      });
      return;
    }

    if (url.pathname.startsWith('/auth/v1/user') && (method === 'PUT' || method === 'PATCH')) {
      const body = asRecord(request.postDataJSON());
      const userData = asRecord(body['data']);
      await route.fulfill({
        status: 200,
        headers: jsonHeaders,
        body: JSON.stringify({
          ...buildMockUser(),
          user_metadata: {
            full_name:
              typeof userData['full_name'] === 'string' ? userData['full_name'] : profile.full_name,
            title: typeof userData['title'] === 'string' ? userData['title'] : profile.title,
          },
        }),
      });
      return;
    }

    // REST: user_profiles
    if (url.pathname.startsWith('/rest/v1/user_profiles')) {
      if (method === 'GET') {
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify(wantsObject ? profile : [profile]),
        });
        return;
      }

      if (method === 'PATCH') {
        const raw = asRecord(request.postDataJSON());
        profile = {
          ...profile,
          full_name: raw['full_name'] !== undefined ? String(raw['full_name']) : profile.full_name,
          title: raw['title'] !== undefined ? String(raw['title']) : profile.title,
        };
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify(wantsObject ? profile : [profile]),
        });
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
          await route.fulfill({
            status: 500,
            headers: jsonHeaders,
            body: JSON.stringify({ message: 'Помилка підключення до бази даних' }),
          });
          return;
        }
        const sorted = [...coaches].sort((a, b) => a.full_name.localeCompare(b.full_name, 'uk'));
        const payload = wantsObject
          ? targetId
            ? (sorted.find((c) => c.id === targetId) ?? null)
            : (sorted[0] ?? null)
          : sorted;
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify(payload),
        });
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
        await route.fulfill({
          status: 201,
          headers: jsonHeaders,
          body: JSON.stringify(wantsObject ? created : [created]),
        });
        return;
      }

      if (method === 'PATCH' && targetId) {
        const raw = asRecord(request.postDataJSON());
        const existing = coaches.find((c) => c.id === targetId);
        if (!existing) {
          await route.fulfill({
            status: 404,
            headers: jsonHeaders,
            body: JSON.stringify({ message: 'Not found' }),
          });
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
        await route.fulfill({
          status: 200,
          headers: jsonHeaders,
          body: JSON.stringify(wantsObject ? updated : [updated]),
        });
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

    await route.fulfill({
      status: 200,
      headers: jsonHeaders,
      body: JSON.stringify([]),
    });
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
