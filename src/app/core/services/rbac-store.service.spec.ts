import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createCoachDefaultPermissions,
  createEmptyPermissions,
  createFullOperationalPermissions,
  createSeniorCoachPermissions,
  RoleModulePermissions,
} from '../models/rbac.model';
import {
  DEFAULT_COACH_ROLE_MODEL_ID,
  RbacStoreService,
  SENIOR_COACH_ROLE_MODEL_ID,
} from './rbac-store.service';
import { SupabaseService } from './supabase.service';

interface MockRoleRow {
  id: string;
  name: string;
  description: string;
  system_default: boolean;
  permissions: RoleModulePermissions;
}

interface MockProfileRow {
  id: string;
  email: string;
  full_name: string;
  title: string;
  is_head_admin: boolean;
  coach_id: string | null;
  role_model_id: string | null;
  active: boolean;
}

describe('RbacStoreService (Supabase-backed)', () => {
  let roleRows: MockRoleRow[];
  let profileRows: MockProfileRow[];
  let seq: number;
  let store: RbacStoreService;

  const makeMockSupabase = () => ({
    client: {
      from: vi.fn((table: string) => ({
        select: vi.fn(() => ({
          order: vi.fn(async () => ({
            data: table === 'role_models' ? [...roleRows] : [...profileRows],
            error: null,
          })),
        })),
        insert: vi.fn((payload: Omit<MockRoleRow, 'id'>) => ({
          select: vi.fn(() => ({
            single: vi.fn(async () => {
              const row: MockRoleRow = {
                id: `role-${++seq}`,
                name: payload.name,
                description: payload.description,
                system_default: payload.system_default,
                permissions: payload.permissions,
              };
              roleRows.push(row);
              return { data: row, error: null };
            }),
          })),
        })),
        update: vi.fn((patch: Record<string, unknown>) => ({
          eq: vi.fn((_col: string, id: string) => ({
            select: vi.fn(() => ({
              single: vi.fn(async () => {
                if (table === 'role_models') {
                  const idx = roleRows.findIndex((r) => r.id === id);
                  if (idx === -1) {
                    return { data: null, error: { message: 'Not found' } };
                  }
                  const updated: MockRoleRow = {
                    ...roleRows[idx]!,
                    name: typeof patch['name'] === 'string' ? patch['name'] : roleRows[idx]!.name,
                    description:
                      typeof patch['description'] === 'string'
                        ? patch['description']
                        : roleRows[idx]!.description,
                    permissions:
                      patch['permissions'] !== undefined
                        ? (patch['permissions'] as RoleModulePermissions)
                        : roleRows[idx]!.permissions,
                  };
                  roleRows[idx] = updated;
                  return { data: updated, error: null };
                }

                const idx = profileRows.findIndex((p) => p.id === id);
                if (idx === -1) {
                  return { data: null, error: { message: 'Not found' } };
                }
                const current = profileRows[idx]!;
                const updated: MockProfileRow = {
                  ...current,
                  role_model_id:
                    'role_model_id' in patch
                      ? (patch['role_model_id'] as string | null)
                      : current.role_model_id,
                  active: typeof patch['active'] === 'boolean' ? patch['active'] : current.active,
                };
                profileRows[idx] = updated;
                return { data: updated, error: null };
              }),
            })),
          })),
        })),
        delete: vi.fn(() => ({
          eq: vi.fn(async (_col: string, id: string) => {
            roleRows = roleRows.filter((r) => r.id !== id);
            return { error: null };
          }),
        })),
      })),
    },
    invokeFunction: vi.fn(async (_name: string, body?: Record<string, unknown>) => {
      const action = body?.['action'];
      if (action === 'create') {
        const created: MockProfileRow = {
          id: `user-${++seq}`,
          email: String(body?.['email'] ?? ''),
          full_name: String(body?.['name'] ?? ''),
          title: String(body?.['title'] ?? ''),
          is_head_admin: false,
          coach_id: typeof body?.['coachId'] === 'string' ? body['coachId'] : null,
          role_model_id: typeof body?.['roleModelId'] === 'string' ? body['roleModelId'] : null,
          active: body?.['active'] !== false,
        };
        profileRows.push(created);
        return { data: { profile: created }, error: null };
      }
      if (action === 'update') {
        const id = String(body?.['userId'] ?? '');
        const idx = profileRows.findIndex((p) => p.id === id);
        if (idx === -1) {
          return { data: { error: 'Not found' }, error: null };
        }
        const updated: MockProfileRow = {
          ...profileRows[idx]!,
          email: String(body?.['email'] ?? profileRows[idx]!.email),
          full_name: String(body?.['name'] ?? profileRows[idx]!.full_name),
          title: String(body?.['title'] ?? profileRows[idx]!.title),
          coach_id:
            body && 'coachId' in body
              ? (body['coachId'] as string | null)
              : profileRows[idx]!.coach_id,
          role_model_id:
            typeof body?.['roleModelId'] === 'string'
              ? body['roleModelId']
              : profileRows[idx]!.role_model_id,
          active: body?.['active'] !== false,
        };
        profileRows[idx] = updated;
        return { data: { profile: updated }, error: null };
      }
      if (action === 'delete') {
        const id = String(body?.['userId'] ?? '');
        profileRows = profileRows.filter((p) => p.id !== id);
        return { data: { ok: true }, error: null };
      }
      return { data: { error: 'Unknown action' }, error: null };
    }),
  });

  beforeEach(() => {
    seq = 0;
    roleRows = [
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
    profileRows = [
      {
        id: 'head-admin-1',
        email: 'admin@sonsukwon.ua',
        full_name: 'Сергій Герасименко',
        title: 'Головний адмін · V Дан',
        is_head_admin: true,
        coach_id: null,
        role_model_id: null,
        active: true,
      },
    ];

    TestBed.configureTestingModule({
      providers: [{ provide: SupabaseService, useValue: makeMockSupabase() }],
    });
    store = TestBed.inject(RbacStoreService);
  });

  it('loads role models and user accounts from Supabase', async () => {
    await store.loadAll(true);

    expect(store.roleModels().length).toBe(2);
    expect(store.getRoleModelById(DEFAULT_COACH_ROLE_MODEL_ID)?.systemDefault).toBe(true);
    expect(store.getRoleModelById(SENIOR_COACH_ROLE_MODEL_ID)?.name).toBe('Старший тренер');
    expect(store.getRoleModelById(null)).toBeUndefined();
    expect(store.userAccounts().length).toBe(1);
    expect(store.activeUserAccounts().length).toBe(1);
  });

  it('creates, updates, deletes role models and clones permissions immutably', async () => {
    await store.loadAll(false);
    expect(store.userAccounts()).toEqual([]);

    const base = createCoachDefaultPermissions();
    const mutablePermissions: RoleModulePermissions = {
      ...base,
      dashboard: { ...base.dashboard },
    };

    const createRes = await store.createRoleModel({
      name: '  Асистент  ',
      description: '  Опис  ',
      permissions: mutablePermissions,
    });
    expect(createRes.ok).toBe(true);
    const created = store.roleModels().find((m) => m.name === 'Асистент');
    expect(created).toBeDefined();
    expect(created?.description).toBe('Опис');

    (mutablePermissions.dashboard as { enabled: boolean }).enabled = true;
    expect(store.getRoleModelById(created!.id)?.permissions.dashboard.enabled).toBe(false);

    const updateRes = await store.updateRoleModel(created!.id, {
      name: 'Оновлена роль',
      description: 'Новий опис',
      permissions: createFullOperationalPermissions(),
    });
    expect(updateRes.ok).toBe(true);
    expect(store.getRoleModelById(created!.id)?.name).toBe('Оновлена роль');
    expect(store.getRoleModelById(created!.id)?.permissions.athletes.delete).toBe(true);

    const missingRes = await store.updateRoleModel('non-existent', {
      name: 'X',
      description: '',
      permissions: createEmptyPermissions(),
    });
    expect(missingRes.ok).toBe(false);

    const deleteRes = await store.deleteRoleModel(created!.id);
    expect(deleteRes.ok).toBe(true);
    expect(store.getRoleModelById(created!.id)).toBeUndefined();
  });

  it('manages user accounts via Edge Function and inline profile patches', async () => {
    await store.loadAll(true);

    const createRes = await store.createUserAccount({
      email: '  Coach.One@Sonsukwon.UA ',
      password: 'secret-password',
      name: '  Тренер Один ',
      title: '  Тренер  ',
      coachId: 'coach-1',
      roleModelId: DEFAULT_COACH_ROLE_MODEL_ID,
      active: true,
    });
    expect(createRes.ok).toBe(true);

    const added = store.getUserAccountByEmail('COACH.ONE@sonsukwon.ua');
    expect(added).toBeDefined();
    expect(added?.email).toBe('coach.one@sonsukwon.ua');
    expect(added?.name).toBe('Тренер Один');
    expect(store.getUserAccountByCoachId('coach-1')?.id).toBe(added?.id);
    expect(store.getAssignedUsersCount(DEFAULT_COACH_ROLE_MODEL_ID)).toBe(1);

    const patchRes = await store.updateUserProfileFields(added!.id, {
      role_model_id: SENIOR_COACH_ROLE_MODEL_ID,
      active: false,
    });
    expect(patchRes.ok).toBe(true);
    expect(store.getAssignedUsersCount(SENIOR_COACH_ROLE_MODEL_ID)).toBe(1);
    expect(store.activeUserAccounts().length).toBe(1);

    const updateRes = await store.updateUserAccount(added!.id, {
      email: 'updated@sonsukwon.ua',
      name: 'Оновлений Тренер',
      title: 'Старший тренер',
      coachId: 'coach-1',
      roleModelId: SENIOR_COACH_ROLE_MODEL_ID,
      active: true,
    });
    expect(updateRes.ok).toBe(true);
    expect(store.getUserAccountById(added!.id)?.name).toBe('Оновлений Тренер');

    const deleteRes = await store.deleteUserAccount(added!.id);
    expect(deleteRes.ok).toBe(true);
    expect(store.getUserAccountById(added!.id)).toBeUndefined();
  });

  it('clears state on logout', async () => {
    await store.loadAll(true);
    expect(store.roleModels().length).toBe(2);
    expect(store.userAccounts().length).toBe(1);

    store.clear();
    expect(store.roleModels()).toEqual([]);
    expect(store.userAccounts()).toEqual([]);
  });
});
