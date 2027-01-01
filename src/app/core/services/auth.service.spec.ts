import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Athlete, TrainingGroup } from '../models/crm.models';
import { formatIsoMonthLocal, shiftIsoMonth } from '../utils/attendance.util';
import { AuthService } from './auth.service';
import {
  DEFAULT_COACH_ROLE_MODEL_ID,
  RbacStoreService,
  SENIOR_COACH_ROLE_MODEL_ID,
} from './rbac-store.service';
import { SupabaseService } from './supabase.service';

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

describe('AuthService', () => {
  let auth: AuthService;
  let rbacStore: RbacStoreService;
  let currentProfileRow: MockProfileRow | null;
  let signInResult: { data: { user: { id: string } | null }; error: Error | null };
  let signOutMock: ReturnType<typeof vi.fn>;
  let updateUserMock: ReturnType<typeof vi.fn>;
  let authChangeCb: ((event: string, session: { user: { id: string } } | null) => void) | null;

  const makeMockSupabase = () => ({
    client: {
      auth: {
        onAuthStateChange: vi.fn(
          (cb: (event: string, session: { user: { id: string } } | null) => void) => {
            authChangeCb = cb;
            return { data: { subscription: { unsubscribe: vi.fn() } } };
          },
        ),
      },
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            maybeSingle: vi.fn(async () => ({ data: currentProfileRow, error: null })),
          })),
        })),
        update: vi.fn((payload: { full_name: string; title: string }) => ({
          eq: vi.fn(() => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => {
                if (!currentProfileRow) {
                  return { data: null, error: { message: 'Profile not found' } };
                }
                currentProfileRow = {
                  ...currentProfileRow,
                  full_name: payload.full_name,
                  title: payload.title,
                };
                return { data: currentProfileRow, error: null };
              }),
            })),
          })),
        })),
      })),
    },
    getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
    signInWithPassword: vi.fn(async () => signInResult),
    signOut: signOutMock,
    updateUser: updateUserMock,
  });

  beforeEach(() => {
    localStorage.clear();
    currentProfileRow = null;
    signInResult = { data: { user: null }, error: new Error('Invalid login') };
    signOutMock = vi.fn(async () => ({ error: null }));
    updateUserMock = vi.fn(async () => ({ data: { user: { id: 'admin-uuid' } }, error: null }));
    authChangeCb = null;

    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: makeMockSupabase() }],
    });
    rbacStore = TestBed.inject(RbacStoreService);
    auth = TestBed.inject(AuthService);
  });

  it('starts unauthenticated when there is no Supabase session', async () => {
    await auth.ensureInitialized();
    expect(auth.initialized()).toBe(true);
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.currentUser()).toBeNull();
    expect(auth.canCreateAthlete()).toBe(false);
    expect(auth.isHeadAdmin()).toBe(false);
    expect(auth.canAccessModule('groups')).toBe(false);
    expect(auth.canAccessModule('management')).toBe(false);
  });

  it('grants head admin (Сергій Герасименко) full access to every module including management', async () => {
    currentProfileRow = {
      id: 'admin-uuid',
      email: 'admin@sonsukwon.ua',
      full_name: 'Сергій Герасименко',
      title: 'Головний адмін · V Дан',
      is_head_admin: true,
      coach_id: null,
      role_model_id: null,
      active: true,
    };
    signInResult = { data: { user: { id: 'admin-uuid' } }, error: null };

    const res = await auth.login('admin@sonsukwon.ua', 'test-password');
    expect(res.ok).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isHeadAdmin()).toBe(true);
    expect(auth.currentUser()?.name).toBe('Сергій Герасименко');
    expect(auth.canChangeBelt()).toBe(true);
    expect(auth.canAccessModule('management')).toBe(true);
    expect(auth.canAccessModule('coaches')).toBe(true);
    expect(auth.canManageCoaches()).toBe(true);
    expect(auth.getDefaultRoute()).toBe('/dashboard');
  });

  it('restricts default coach role model strictly to groups module (own groups/students, current month)', async () => {
    currentProfileRow = {
      id: 'coach-user-uuid',
      email: 'coach@sonsukwon.ua',
      full_name: 'Тренер Клубу',
      title: 'Тренер · 3 Дан',
      is_head_admin: false,
      coach_id: 'coach-2',
      role_model_id: DEFAULT_COACH_ROLE_MODEL_ID,
      active: true,
    };
    signInResult = { data: { user: { id: 'coach-user-uuid' } }, error: null };

    const res = await auth.login('coach@sonsukwon.ua', 'test-password');
    expect(res.ok).toBe(true);
    expect(auth.isHeadAdmin()).toBe(false);
    expect(auth.currentCoachId()).toBe('coach-2');
    expect(auth.canAccessModule('groups')).toBe(true);
    expect(auth.canAccessModule('dashboard')).toBe(false);
    expect(auth.canAccessModule('coaches')).toBe(false);
    expect(auth.canAccessModule('management')).toBe(false);
    expect(auth.getDefaultRoute()).toBe('/groups');
    expect(auth.hasOwnGroupsScopeOnly()).toBe(true);
    expect(auth.isAttendanceRestrictedToCurrentMonth()).toBe(true);
  });

  it('rejects invalid credentials and inactive accounts', async () => {
    signInResult = { data: { user: null }, error: new Error('Invalid credentials') };
    const badRes = await auth.login('admin@sonsukwon.ua', 'wrong');
    expect(badRes.ok).toBe(false);
    expect(auth.isAuthenticated()).toBe(false);

    currentProfileRow = {
      id: 'inactive-uuid',
      email: 'inactive@sonsukwon.ua',
      full_name: 'Неактивний',
      title: 'Тренер',
      is_head_admin: false,
      coach_id: null,
      role_model_id: DEFAULT_COACH_ROLE_MODEL_ID,
      active: false,
    };
    signInResult = { data: { user: { id: 'inactive-uuid' } }, error: null };
    const inactiveRes = await auth.login('inactive@sonsukwon.ua', 'test-password');
    expect(inactiveRes.ok).toBe(false);
    expect(inactiveRes.error).toContain('деактивовано');
    expect(signOutMock).toHaveBeenCalledTimes(1);
  });

  it('clears session and revokes permissions on logout', async () => {
    currentProfileRow = {
      id: 'admin-uuid',
      email: 'admin@sonsukwon.ua',
      full_name: 'Сергій Герасименко',
      title: 'Головний адмін · V Дан',
      is_head_admin: true,
      coach_id: null,
      role_model_id: null,
      active: true,
    };
    signInResult = { data: { user: { id: 'admin-uuid' } }, error: null };
    await auth.login('admin@sonsukwon.ua', 'test-password');
    expect(auth.isAuthenticated()).toBe(true);

    await auth.logout();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.currentUser()).toBeNull();
    expect(signOutMock).toHaveBeenCalled();

    // Also clears on SIGNED_OUT event
    authChangeCb?.('SIGNED_OUT', null);
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('enforces group visibility, student visibility, and current-month attendance checks', async () => {
    const currentMonth = formatIsoMonthLocal();
    const prevMonth = shiftIsoMonth(currentMonth, -1);

    const ownGroup: TrainingGroup = {
      id: 'g-1',
      name: 'Група 1',
      coachIds: ['coach-1'],
      athleteIds: ['ath-1', 'ath-5'],
      schedule: 'Пн, Ср',
      gymLocation: 'Зал 1',
      ageCategory: '12–15',
      description: '',
      sessionPrice: 200,
      active: true,
    };
    const otherGroup: TrainingGroup = { ...ownGroup, id: 'g-other', coachIds: ['coach-2'] };
    const ownAthlete: Athlete = {
      id: 'ath-1',
      fullName: 'Свій учень',
      birthDate: '2012-01-01',
      weightKg: 45,
      beltRank: '5_gup',
      coachId: 'coach-1',
      active: true,
      phone: '',
      notes: '',
    };
    const otherAthlete: Athlete = { ...ownAthlete, id: 'ath-5', coachId: 'coach-2' };

    currentProfileRow = {
      id: 'coach-1-uuid',
      email: 'coach1@sonsukwon.ua',
      full_name: 'Тренер 1',
      title: 'Тренер',
      is_head_admin: false,
      coach_id: 'coach-1',
      role_model_id: DEFAULT_COACH_ROLE_MODEL_ID,
      active: true,
    };
    signInResult = { data: { user: { id: 'coach-1-uuid' } }, error: null };
    await auth.login('coach1@sonsukwon.ua', 'test-password');

    expect(auth.canViewGroup(ownGroup)).toBe(true);
    expect(auth.canViewGroup(otherGroup)).toBe(false);
    expect(auth.canViewAthleteInGroup(ownAthlete)).toBe(true);
    expect(auth.canViewAthleteInGroup(otherAthlete)).toBe(false);
    expect(auth.canMarkAttendanceForGroup(ownGroup, currentMonth)).toBe(true);
    expect(auth.canMarkAttendanceForGroup(ownGroup, prevMonth)).toBe(false);
    expect(auth.canEditAttendanceAmounts(ownGroup, currentMonth)).toBe(false);

    // Updating role model to senior coach updates access reactively
    const defaultModel = rbacStore.getRoleModelById(DEFAULT_COACH_ROLE_MODEL_ID);
    const seniorModel = rbacStore.getRoleModelById(SENIOR_COACH_ROLE_MODEL_ID);
    if (!defaultModel || !seniorModel) {
      throw new Error('Default role models must exist.');
    }
    rbacStore.updateRoleModel(defaultModel.id, {
      name: defaultModel.name,
      description: defaultModel.description,
      permissions: seniorModel.permissions,
    });
    expect(auth.canViewAttendanceReport()).toBe(true);
    expect(auth.isAttendanceRestrictedToCurrentMonth()).toBe(false);
  });

  it('updates current user profile and reflects changes in currentUser signal', async () => {
    currentProfileRow = {
      id: 'admin-uuid',
      email: 'admin@sonsukwon.ua',
      full_name: 'Сергій Герасименко',
      title: 'Головний адмін · V Дан',
      is_head_admin: true,
      coach_id: null,
      role_model_id: null,
      active: true,
    };
    signInResult = { data: { user: { id: 'admin-uuid' } }, error: null };
    await auth.login('admin@sonsukwon.ua', 'test-password');

    const badRes = await auth.updateProfile({ fullName: 'А', title: '' });
    expect(badRes.ok).toBe(false);

    const okRes = await auth.updateProfile({
      fullName: 'Сергій Герасименко (Оновлено)',
      title: 'Головний адмін · VI Дан',
    });
    expect(okRes.ok).toBe(true);
    expect(auth.currentUser()?.name).toBe('Сергій Герасименко (Оновлено)');
    expect(auth.currentUser()?.title).toBe('Головний адмін · VI Дан');
    expect(updateUserMock).toHaveBeenCalledWith({
      data: {
        full_name: 'Сергій Герасименко (Оновлено)',
        title: 'Головний адмін · VI Дан',
      },
    });
  });

  it('updates password via Supabase Auth and enforces minimum password length', async () => {
    currentProfileRow = {
      id: 'admin-uuid',
      email: 'admin@sonsukwon.ua',
      full_name: 'Сергій Герасименко',
      title: 'Головний адмін · V Дан',
      is_head_admin: true,
      coach_id: null,
      role_model_id: null,
      active: true,
    };
    signInResult = { data: { user: { id: 'admin-uuid' } }, error: null };
    await auth.login('admin@sonsukwon.ua', 'test-password');

    const shortRes = await auth.updatePassword('12345');
    expect(shortRes.ok).toBe(false);
    expect(updateUserMock).not.toHaveBeenCalled();

    const okRes = await auth.updatePassword('newpass123');
    expect(okRes.ok).toBe(true);
    expect(updateUserMock).toHaveBeenCalledWith({ password: 'newpass123' });
  });
});
