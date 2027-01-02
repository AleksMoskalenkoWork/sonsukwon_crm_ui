import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { App } from './app';
import { routes } from './app.routes';
import {
  createCoachDefaultPermissions,
  createSeniorCoachPermissions,
} from './core/models/rbac.model';
import { AuthService } from './core/services/auth.service';
import {
  DEFAULT_COACH_ROLE_MODEL_ID,
  SENIOR_COACH_ROLE_MODEL_ID,
} from './core/services/rbac-store.service';
import { SupabaseService } from './core/services/supabase.service';

interface MockProfileRow {
  readonly id: string;
  readonly email: string;
  readonly full_name: string;
  readonly title: string;
  readonly is_head_admin: boolean;
  readonly coach_id: string | null;
  readonly role_model_id: string | null;
  readonly active: boolean;
}

const DEFAULT_ROLE_ROWS = [
  {
    id: DEFAULT_COACH_ROLE_MODEL_ID,
    name: 'Тренер (базовий)',
    description: 'Базова роль тренера',
    system_default: true,
    permissions: createCoachDefaultPermissions(),
  },
  {
    id: SENIOR_COACH_ROLE_MODEL_ID,
    name: 'Старший тренер',
    description: 'Розширена роль тренера',
    system_default: false,
    permissions: createSeniorCoachPermissions(),
  },
];

function requireHtmlElement(el: unknown): HTMLElement {
  if (!(el instanceof HTMLElement)) {
    throw new Error('Expected nativeElement to be an HTMLElement.');
  }
  return el;
}

describe('App', () => {
  let profileRow: MockProfileRow | null;
  let userId: string | null;

  beforeEach(async () => {
    profileRow = null;
    userId = null;

    const mockSupabase = {
      client: {
        auth: {
          onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
        },
        from: vi.fn((table: string) => {
          const getRows = () => {
            if (table === 'role_models') {
              return DEFAULT_ROLE_ROWS;
            }
            if (table === 'user_profiles') {
              return profileRow ? [profileRow] : [];
            }
            return [];
          };
          const queryPromise = Promise.resolve({ data: getRows(), error: null });
          return {
            select: vi.fn(() =>
              Object.assign(queryPromise, {
                eq: vi.fn(() => ({
                  maybeSingle: vi.fn(async () => ({
                    data: table === 'user_profiles' ? profileRow : null,
                    error: null,
                  })),
                })),
                order: vi.fn(async () => ({ data: getRows(), error: null })),
              }),
            ),
          };
        }),
      },
      getSession: vi.fn(async () => ({
        data: { session: userId ? { user: { id: userId } } : null },
        error: null,
      })),
      signInWithPassword: vi.fn(async () => ({
        data: { user: userId ? { id: userId } : null },
        error: userId ? null : new Error('Invalid login'),
      })),
      signOut: vi.fn(async () => ({ error: null })),
    };

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), { provide: SupabaseService, useValue: mockSupabase }],
    }).compileComponents();
  });

  it('should create the app root', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should redirect unauthenticated user to /login without sidenav', async () => {
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/dashboard');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url.startsWith('/login')).toBe(true);
    expect(fixture.nativeElement.querySelector('mat-sidenav')).toBeNull();
  });

  it('should render full navigation including Тренери and Керування for Head Admin', async () => {
    userId = 'admin-uuid';
    profileRow = {
      id: 'admin-uuid',
      email: 'admin@sonsukwon.ua',
      full_name: 'Сергій Герасименко',
      title: 'Головний адмін · V Дан',
      is_head_admin: true,
      coach_id: null,
      role_model_id: null,
      active: true,
    };

    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    await auth.ensureInitialized();

    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/dashboard');
    fixture.detectChanges();
    await fixture.whenStable();

    const compiled = requireHtmlElement(fixture.nativeElement);
    expect(compiled.querySelector('mat-sidenav')).not.toBeNull();
    expect(compiled.textContent).toContain('Сонсуквон');
    expect(compiled.textContent).toContain('Тренери');
    expect(compiled.textContent).toContain('Групи');
    expect(compiled.textContent).toContain('Керування');
  });

  it('should redirect default coach strictly to /groups and show only Групи in nav', async () => {
    userId = 'coach-uuid';
    profileRow = {
      id: 'coach-uuid',
      email: 'coach@sonsukwon.ua',
      full_name: 'Тренер Клубу',
      title: 'Тренер',
      is_head_admin: false,
      coach_id: 'coach-2',
      role_model_id: DEFAULT_COACH_ROLE_MODEL_ID,
      active: true,
    };

    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    await auth.ensureInitialized();

    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/management');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(router.url).toBe('/groups');

    const navLinks = Array.from(
      requireHtmlElement(fixture.nativeElement).querySelectorAll('mat-nav-list a .nav-label'),
    ).map((el) => el.textContent?.trim());
    expect(navLinks).toEqual(['Групи']);
  });
});
