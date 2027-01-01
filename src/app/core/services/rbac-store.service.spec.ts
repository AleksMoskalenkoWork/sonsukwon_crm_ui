import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  createCoachDefaultPermissions,
  createEmptyPermissions,
  createFullOperationalPermissions,
  RoleModulePermissions,
} from '../models/rbac.model';
import {
  CURRENT_RBAC_SCHEMA_VERSION,
  DEFAULT_COACH_ROLE_MODEL_ID,
  RBAC_STATE_STORAGE_KEY,
  RbacStoreService,
  SENIOR_COACH_ROLE_MODEL_ID,
} from './rbac-store.service';

describe('RbacStoreService', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('initializes with default role models and empty user accounts', () => {
    const store = TestBed.inject(RbacStoreService);

    expect(store.roleModels().length).toBe(2);
    expect(store.getRoleModelById(DEFAULT_COACH_ROLE_MODEL_ID)?.systemDefault).toBe(true);
    expect(store.getRoleModelById(SENIOR_COACH_ROLE_MODEL_ID)?.name).toBe('Старший тренер');
    expect(store.getRoleModelById(null)).toBeUndefined();
    expect(store.userAccounts()).toEqual([]);
    expect(store.activeUserAccounts()).toEqual([]);
  });

  it('adds, updates, deletes role models and clones permissions immutably', () => {
    const store = TestBed.inject(RbacStoreService);
    const base = createCoachDefaultPermissions();
    const mutablePermissions: RoleModulePermissions = {
      ...base,
      dashboard: { ...base.dashboard },
    };

    const created = store.addRoleModel({
      name: '  Асистент  ',
      description: '  Опис  ',
      permissions: mutablePermissions,
    });
    expect(created.name).toBe('Асистент');
    expect(created.description).toBe('Опис');

    // Mutate input reference after creation and confirm stored copy is unaffected.
    (mutablePermissions.dashboard as { enabled: boolean }).enabled = true;
    expect(store.getRoleModelById(created.id)?.permissions.dashboard.enabled).toBe(false);

    const updated = store.updateRoleModel(created.id, {
      name: 'Оновлена роль',
      description: 'Новий опис',
      permissions: createFullOperationalPermissions(),
    });
    expect(updated?.name).toBe('Оновлена роль');
    expect(store.getRoleModelById(created.id)?.permissions.athletes.delete).toBe(true);
    expect(
      store.updateRoleModel('non-existent', {
        name: 'X',
        description: '',
        permissions: createEmptyPermissions(),
      }),
    ).toBeUndefined();

    store.deleteRoleModel(created.id);
    expect(store.getRoleModelById(created.id)).toBeUndefined();
  });

  it('manages user accounts, normalizes email, tracks counts, and protects head admin', () => {
    const store = TestBed.inject(RbacStoreService);

    const added = store.addUserAccount({
      email: '  Coach.One@Sonsukwon.UA ',
      password: 'secret-password',
      name: '  Тренер Один ',
      title: '  Тренер  ',
      coachId: 'coach-1',
      roleModelId: DEFAULT_COACH_ROLE_MODEL_ID,
      active: true,
    });

    expect(added.email).toBe('coach.one@sonsukwon.ua');
    expect(added.name).toBe('Тренер Один');
    expect(added.title).toBe('Тренер');
    expect(store.getUserAccountById(added.id)).toEqual(added);
    expect(store.getUserAccountByEmail('COACH.ONE@sonsukwon.ua')).toEqual(added);
    expect(store.getUserAccountByCoachId('coach-1')).toEqual(added);
    expect(store.getAssignedUsersCount(DEFAULT_COACH_ROLE_MODEL_ID)).toBe(1);
    expect(store.activeUserAccounts().length).toBe(1);

    const updated = store.updateUserAccount(added.id, {
      email: '  updated@sonsukwon.ua  ',
      active: false,
      roleModelId: SENIOR_COACH_ROLE_MODEL_ID,
    });
    expect(updated?.email).toBe('updated@sonsukwon.ua');
    expect(store.activeUserAccounts().length).toBe(0);
    expect(store.getAssignedUsersCount(SENIOR_COACH_ROLE_MODEL_ID)).toBe(1);

    store.deleteUserAccount(added.id);
    expect(store.getUserAccountById(added.id)).toBeUndefined();
  });

  it('persists state to localStorage and protects head admin account from edit/delete', () => {
    const persisted = {
      version: CURRENT_RBAC_SCHEMA_VERSION,
      roleModels: [
        {
          id: DEFAULT_COACH_ROLE_MODEL_ID,
          name: 'Тренер (базовий)',
          description: 'desc',
          permissions: createCoachDefaultPermissions(),
        },
      ],
      userAccounts: [
        {
          id: 'head-admin-1',
          email: 'admin@sonsukwon.ua',
          password: 'pw',
          name: 'Head Admin',
          title: 'Admin',
          isHeadAdmin: true,
          coachId: null,
          roleModelId: null,
          active: true,
        },
      ],
    };
    localStorage.setItem(RBAC_STATE_STORAGE_KEY, JSON.stringify(persisted));

    const store = TestBed.inject(RbacStoreService);
    expect(store.userAccounts().length).toBe(1);
    expect(store.updateUserAccount('head-admin-1', { name: 'Hacked' })).toBeUndefined();
    store.deleteUserAccount('head-admin-1');
    expect(store.getUserAccountById('head-admin-1')?.name).toBe('Head Admin');

    store.addRoleModel({
      name: 'Тимчасова',
      description: '',
      permissions: createEmptyPermissions(),
    });
    const raw = localStorage.getItem(RBAC_STATE_STORAGE_KEY);
    expect(raw).toContain('Тимчасова');
  });

  it('falls back to default state on corrupted JSON or mismatched schema version', () => {
    localStorage.setItem(RBAC_STATE_STORAGE_KEY, '{not-valid-json');
    const storeCorrupted = TestBed.inject(RbacStoreService);
    expect(storeCorrupted.roleModels().length).toBe(2);
    expect(storeCorrupted.userAccounts()).toEqual([]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    localStorage.setItem(
      RBAC_STATE_STORAGE_KEY,
      JSON.stringify({ version: 999, roleModels: [], userAccounts: [] }),
    );
    const storeWrongVersion = TestBed.inject(RbacStoreService);
    expect(storeWrongVersion.roleModels().length).toBe(2);
  });
});
