import { computed, Injectable, signal } from '@angular/core';

import {
  cloneRolePermissions,
  createCoachDefaultPermissions,
  createSeniorCoachPermissions,
  RbacState,
  RoleModel,
  RoleModulePermissions,
  UserAccount,
} from '../models/rbac.model';

export const CURRENT_RBAC_SCHEMA_VERSION = 2;
export const RBAC_STATE_STORAGE_KEY = 'sonsukwon_rbac_state_v2';
export const DEFAULT_COACH_ROLE_MODEL_ID = 'role-coach-default';
export const SENIOR_COACH_ROLE_MODEL_ID = 'role-senior-coach';

export interface RoleModelPayload {
  readonly name: string;
  readonly description: string;
  readonly permissions: RoleModulePermissions;
}

export interface UserAccountPayload {
  readonly email: string;
  readonly password: string;
  readonly name: string;
  readonly title: string;
  readonly coachId: string | null;
  readonly roleModelId: string;
  readonly active: boolean;
}

export function createDefaultRbacState(): RbacState {
  return {
    version: CURRENT_RBAC_SCHEMA_VERSION,
    roleModels: [
      {
        id: DEFAULT_COACH_ROLE_MODEL_ID,
        name: 'Тренер (базовий)',
        description:
          'Бачить лише власні групи та власних учнів, проставляє присутність тільки за поточний місяць. Доступ до інших модулів вимкнено.',
        systemDefault: true,
        permissions: createCoachDefaultPermissions(),
      },
      {
        id: SENIOR_COACH_ROLE_MODEL_ID,
        name: 'Старший тренер',
        description:
          'Доступ до основних робочих модулів, усіх груп і відміток за будь-який місяць, перегляд звітів (без керування доступами та зміною поясів).',
        permissions: createSeniorCoachPermissions(),
      },
    ],
    userAccounts: [],
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isScope(value: unknown): boolean {
  return value === 'own' || value === 'all';
}

function isValidPermissions(value: unknown): value is RoleModulePermissions {
  if (!isObject(value)) {
    return false;
  }
  const dashboard = value['dashboard'];
  const athletes = value['athletes'];
  const groups = value['groups'];
  const coaches = value['coaches'];
  const competitions = value['competitions'];
  const applications = value['applications'];
  const attestations = value['attestations'];
  const ratings = value['ratings'];
  const seasonBest = value['season_best'];

  return (
    isObject(dashboard) &&
    typeof dashboard['enabled'] === 'boolean' &&
    isScope(dashboard['scope']) &&
    isObject(athletes) &&
    typeof athletes['enabled'] === 'boolean' &&
    isScope(athletes['scope']) &&
    typeof athletes['create'] === 'boolean' &&
    typeof athletes['edit'] === 'boolean' &&
    typeof athletes['changeBelt'] === 'boolean' &&
    typeof athletes['reassignCoach'] === 'boolean' &&
    typeof athletes['delete'] === 'boolean' &&
    isObject(groups) &&
    typeof groups['enabled'] === 'boolean' &&
    isScope(groups['groupsScope']) &&
    isScope(groups['studentsScope']) &&
    typeof groups['markAttendance'] === 'boolean' &&
    (groups['attendancePeriod'] === 'current_month' ||
      groups['attendancePeriod'] === 'any_month') &&
    typeof groups['editAmounts'] === 'boolean' &&
    typeof groups['manageGroups'] === 'boolean' &&
    typeof groups['viewReport'] === 'boolean' &&
    isObject(coaches) &&
    typeof coaches['enabled'] === 'boolean' &&
    typeof coaches['viewRatings'] === 'boolean' &&
    typeof coaches['viewProfiles'] === 'boolean' &&
    typeof coaches['manage'] === 'boolean' &&
    isObject(competitions) &&
    typeof competitions['enabled'] === 'boolean' &&
    typeof competitions['manage'] === 'boolean' &&
    typeof competitions['manageResults'] === 'boolean' &&
    isObject(applications) &&
    typeof applications['enabled'] === 'boolean' &&
    isScope(applications['scope']) &&
    typeof applications['submit'] === 'boolean' &&
    typeof applications['withdraw'] === 'boolean' &&
    typeof applications['approve'] === 'boolean' &&
    isObject(attestations) &&
    typeof attestations['enabled'] === 'boolean' &&
    isScope(attestations['scope']) &&
    typeof attestations['manageSessions'] === 'boolean' &&
    typeof attestations['addCandidate'] === 'boolean' &&
    typeof attestations['evaluate'] === 'boolean' &&
    isObject(ratings) &&
    typeof ratings['enabled'] === 'boolean' &&
    isScope(ratings['scope']) &&
    isObject(seasonBest) &&
    typeof seasonBest['enabled'] === 'boolean' &&
    typeof seasonBest['approve'] === 'boolean'
  );
}

function isValidRoleModel(value: unknown): value is RoleModel {
  if (!isObject(value)) {
    return false;
  }
  return (
    typeof value['id'] === 'string' &&
    typeof value['name'] === 'string' &&
    typeof value['description'] === 'string' &&
    isValidPermissions(value['permissions'])
  );
}

function isValidUserAccount(value: unknown): value is UserAccount {
  if (!isObject(value)) {
    return false;
  }
  return (
    typeof value['id'] === 'string' &&
    typeof value['email'] === 'string' &&
    typeof value['password'] === 'string' &&
    typeof value['name'] === 'string' &&
    typeof value['title'] === 'string' &&
    typeof value['isHeadAdmin'] === 'boolean' &&
    (typeof value['coachId'] === 'string' || value['coachId'] === null) &&
    (typeof value['roleModelId'] === 'string' || value['roleModelId'] === null) &&
    typeof value['active'] === 'boolean'
  );
}

function isValidRbacState(value: unknown): value is RbacState {
  if (!isObject(value)) {
    return false;
  }
  return (
    value['version'] === CURRENT_RBAC_SCHEMA_VERSION &&
    Array.isArray(value['roleModels']) &&
    Array.isArray(value['userAccounts']) &&
    value['roleModels'].every(isValidRoleModel) &&
    value['userAccounts'].every(isValidUserAccount)
  );
}

function loadRbacState(): RbacState {
  try {
    if (typeof localStorage === 'undefined') {
      return createDefaultRbacState();
    }
    const raw = localStorage.getItem(RBAC_STATE_STORAGE_KEY);
    if (!raw) {
      return createDefaultRbacState();
    }
    const parsed: unknown = JSON.parse(raw);
    return isValidRbacState(parsed) ? parsed : createDefaultRbacState();
  } catch {
    return createDefaultRbacState();
  }
}

function generateId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${randomPart}`;
}

@Injectable({ providedIn: 'root' })
export class RbacStoreService {
  private readonly stateSignal = signal<RbacState>(loadRbacState());

  readonly roleModels = computed(() => this.stateSignal().roleModels);
  readonly userAccounts = computed(() => this.stateSignal().userAccounts);
  readonly activeUserAccounts = computed(() =>
    this.stateSignal().userAccounts.filter((account) => account.active),
  );

  getRoleModelById(roleModelId: string | null): RoleModel | undefined {
    if (!roleModelId) {
      return undefined;
    }
    return this.stateSignal().roleModels.find((model) => model.id === roleModelId);
  }

  getUserAccountById(accountId: string): UserAccount | undefined {
    return this.stateSignal().userAccounts.find((account) => account.id === accountId);
  }

  getUserAccountByEmail(email: string): UserAccount | undefined {
    const normalized = email.trim().toLowerCase();
    return this.stateSignal().userAccounts.find(
      (account) => account.email.toLowerCase() === normalized,
    );
  }

  getUserAccountByCoachId(coachId: string): UserAccount | undefined {
    return this.stateSignal().userAccounts.find((account) => account.coachId === coachId);
  }

  getAssignedUsersCount(roleModelId: string): number {
    return this.stateSignal().userAccounts.filter((acc) => acc.roleModelId === roleModelId).length;
  }

  addRoleModel(payload: RoleModelPayload): RoleModel {
    const model: RoleModel = {
      id: generateId('role'),
      name: payload.name.trim(),
      description: payload.description.trim(),
      permissions: cloneRolePermissions(payload.permissions),
    };
    this.updateState((state) => ({
      ...state,
      roleModels: [...state.roleModels, model],
    }));
    return model;
  }

  updateRoleModel(roleModelId: string, payload: RoleModelPayload): RoleModel | undefined {
    const existing = this.getRoleModelById(roleModelId);
    if (!existing) {
      return undefined;
    }
    const updated: RoleModel = {
      ...existing,
      name: payload.name.trim(),
      description: payload.description.trim(),
      permissions: cloneRolePermissions(payload.permissions),
    };
    this.updateState((state) => ({
      ...state,
      roleModels: state.roleModels.map((item) => (item.id === roleModelId ? updated : item)),
    }));
    return updated;
  }

  deleteRoleModel(roleModelId: string): void {
    this.updateState((state) => ({
      ...state,
      roleModels: state.roleModels.filter((item) => item.id !== roleModelId),
    }));
  }

  addUserAccount(payload: UserAccountPayload): UserAccount {
    const account: UserAccount = {
      id: generateId('user'),
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      name: payload.name.trim(),
      title: payload.title.trim(),
      isHeadAdmin: false,
      coachId: payload.coachId,
      roleModelId: payload.roleModelId,
      active: payload.active,
    };
    this.updateState((state) => ({
      ...state,
      userAccounts: [...state.userAccounts, account],
    }));
    return account;
  }

  updateUserAccount(accountId: string, payload: Partial<UserAccountPayload>): UserAccount | undefined {
    const existing = this.getUserAccountById(accountId);
    if (!existing || existing.isHeadAdmin) {
      return undefined;
    }
    const updated: UserAccount = {
      ...existing,
      email: payload.email !== undefined ? payload.email.trim().toLowerCase() : existing.email,
      password: payload.password !== undefined ? payload.password : existing.password,
      name: payload.name !== undefined ? payload.name.trim() : existing.name,
      title: payload.title !== undefined ? payload.title.trim() : existing.title,
      coachId: payload.coachId !== undefined ? payload.coachId : existing.coachId,
      roleModelId: payload.roleModelId !== undefined ? payload.roleModelId : existing.roleModelId,
      active: payload.active !== undefined ? payload.active : existing.active,
    };
    this.updateState((state) => ({
      ...state,
      userAccounts: state.userAccounts.map((item) => (item.id === accountId ? updated : item)),
    }));
    return updated;
  }

  deleteUserAccount(accountId: string): void {
    this.updateState((state) => ({
      ...state,
      userAccounts: state.userAccounts.filter(
        (item) => item.id !== accountId || item.isHeadAdmin,
      ),
    }));
  }

  private updateState(updater: (current: RbacState) => RbacState): void {
    const next = updater(this.stateSignal());
    this.stateSignal.set(next);
    this.persist(next);
  }

  private persist(state: RbacState): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(RBAC_STATE_STORAGE_KEY, JSON.stringify(state));
      }
    } catch {
      // Ignore storage quota errors in restricted environments.
    }
  }
}
