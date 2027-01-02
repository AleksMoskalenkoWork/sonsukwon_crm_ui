import { computed, inject, Injectable, signal } from '@angular/core';

import { ActionResult } from '../models/crm.models';
import {
  cloneRolePermissions,
  RoleModel,
  RoleModulePermissions,
  UserAccount,
} from '../models/rbac.model';
import { extractErrorMessage } from '../utils/error.util';
import { SupabaseService } from './supabase.service';

export const DEFAULT_COACH_ROLE_MODEL_ID = 'role-coach-default';
export const SENIOR_COACH_ROLE_MODEL_ID = 'role-senior-coach';

export interface RoleModelPayload {
  readonly name: string;
  readonly description: string;
  readonly permissions: RoleModulePermissions;
}

export interface UserAccountPayload {
  readonly email: string;
  readonly password?: string;
  readonly name: string;
  readonly title: string;
  readonly coachId: string | null;
  readonly roleModelId: string;
  readonly active: boolean;
}

export interface UserProfilePatch {
  readonly role_model_id?: string | null;
  readonly active?: boolean;
}

interface RoleModelRow {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly system_default: boolean;
  readonly permissions: RoleModulePermissions;
}

interface UserProfileRow {
  readonly id: string;
  readonly email: string;
  readonly full_name: string;
  readonly title: string;
  readonly is_head_admin: boolean;
  readonly coach_id: string | null;
  readonly role_model_id: string | null;
  readonly active: boolean;
}

interface ManageUsersResponse {
  readonly profile?: UserProfileRow;
  readonly ok?: boolean;
  readonly error?: string;
}

const ROLE_MODEL_COLUMNS = 'id, name, description, system_default, permissions';
const USER_PROFILE_COLUMNS =
  'id, email, full_name, title, is_head_admin, coach_id, role_model_id, active';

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

function isRoleModelRow(value: unknown): value is RoleModelRow {
  if (!isObject(value)) {
    return false;
  }
  return (
    typeof value['id'] === 'string' &&
    typeof value['name'] === 'string' &&
    typeof value['description'] === 'string' &&
    typeof value['system_default'] === 'boolean' &&
    isValidPermissions(value['permissions'])
  );
}

function isUserProfileRow(value: unknown): value is UserProfileRow {
  if (!isObject(value)) {
    return false;
  }
  return (
    typeof value['id'] === 'string' &&
    typeof value['email'] === 'string' &&
    typeof value['full_name'] === 'string' &&
    typeof value['title'] === 'string' &&
    typeof value['is_head_admin'] === 'boolean' &&
    (typeof value['coach_id'] === 'string' || value['coach_id'] === null) &&
    (typeof value['role_model_id'] === 'string' || value['role_model_id'] === null) &&
    typeof value['active'] === 'boolean'
  );
}

function mapRoleModelRow(row: RoleModelRow): RoleModel {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    systemDefault: row.system_default,
    permissions: cloneRolePermissions(row.permissions),
  };
}

function mapUserProfileRow(row: UserProfileRow): UserAccount {
  return {
    id: row.id,
    email: row.email,
    name: row.full_name,
    title: row.title,
    isHeadAdmin: row.is_head_admin,
    coachId: row.coach_id,
    roleModelId: row.role_model_id,
    active: row.active,
  };
}

function sortRoleModels(list: readonly RoleModel[]): RoleModel[] {
  return [...list].sort((a, b) => {
    const aSys = a.systemDefault ? 1 : 0;
    const bSys = b.systemDefault ? 1 : 0;
    if (bSys !== aSys) {
      return bSys - aSys;
    }
    return a.name.localeCompare(b.name, 'uk');
  });
}

function sortUserAccounts(list: readonly UserAccount[]): UserAccount[] {
  return [...list].sort((a, b) => {
    const aAdmin = a.isHeadAdmin ? 1 : 0;
    const bAdmin = b.isHeadAdmin ? 1 : 0;
    if (bAdmin !== aAdmin) {
      return bAdmin - aAdmin;
    }
    return a.name.localeCompare(b.name, 'uk');
  });
}

async function extractFunctionError(
  error: unknown,
  response: Response | undefined,
  fallback: string,
): Promise<string> {
  if (response) {
    try {
      const payload: unknown = await response.clone().json();
      if (isObject(payload) && typeof payload['error'] === 'string' && payload['error'].trim()) {
        return payload['error'];
      }
    } catch {
      // Ignore non-JSON error bodies and fall back to extractErrorMessage.
    }
  }
  return extractErrorMessage(error, fallback);
}

@Injectable({ providedIn: 'root' })
export class RbacStoreService {
  private readonly supabase = inject(SupabaseService);

  private readonly roleModelsSignal = signal<RoleModel[]>([]);
  private readonly userAccountsSignal = signal<UserAccount[]>([]);
  private readonly loadingSignal = signal(false);
  private readonly errorSignal = signal<string | null>(null);

  readonly roleModels = this.roleModelsSignal.asReadonly();
  readonly userAccounts = this.userAccountsSignal.asReadonly();
  readonly activeUserAccounts = computed(() =>
    this.userAccountsSignal().filter((account) => account.active),
  );
  readonly loading = this.loadingSignal.asReadonly();
  readonly error = this.errorSignal.asReadonly();

  clear(): void {
    this.roleModelsSignal.set([]);
    this.userAccountsSignal.set([]);
    this.loadingSignal.set(false);
    this.errorSignal.set(null);
  }

  async loadAll(includeUsers: boolean): Promise<void> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);
    try {
      if (includeUsers) {
        await Promise.all([this.loadRoleModels(), this.loadUserAccounts()]);
      } else {
        this.userAccountsSignal.set([]);
        await this.loadRoleModels();
      }
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async loadRoleModels(): Promise<void> {
    try {
      const { data, error } = await this.supabase.client
        .from('role_models')
        .select(ROLE_MODEL_COLUMNS)
        .order('name', { ascending: true });

      if (error) {
        this.errorSignal.set(error.message);
        return;
      }
      const rows = Array.isArray(data) ? data.filter(isRoleModelRow) : [];
      this.roleModelsSignal.set(sortRoleModels(rows.map(mapRoleModelRow)));
    } catch (err: unknown) {
      this.errorSignal.set(extractErrorMessage(err, 'Не вдалося завантажити моделі керування.'));
    }
  }

  async loadUserAccounts(): Promise<void> {
    try {
      const { data, error } = await this.supabase.client
        .from('user_profiles')
        .select(USER_PROFILE_COLUMNS)
        .order('full_name', { ascending: true });

      if (error) {
        this.errorSignal.set(error.message);
        return;
      }
      const rows = Array.isArray(data) ? data.filter(isUserProfileRow) : [];
      this.userAccountsSignal.set(sortUserAccounts(rows.map(mapUserProfileRow)));
    } catch (err: unknown) {
      this.errorSignal.set(extractErrorMessage(err, 'Не вдалося завантажити користувачів.'));
    }
  }

  getRoleModelById(roleModelId: string | null): RoleModel | undefined {
    if (!roleModelId) {
      return undefined;
    }
    return this.roleModelsSignal().find((model) => model.id === roleModelId);
  }

  getUserAccountById(accountId: string): UserAccount | undefined {
    return this.userAccountsSignal().find((account) => account.id === accountId);
  }

  getUserAccountByEmail(email: string): UserAccount | undefined {
    const normalized = email.trim().toLowerCase();
    return this.userAccountsSignal().find((account) => account.email.toLowerCase() === normalized);
  }

  getUserAccountByCoachId(coachId: string): UserAccount | undefined {
    return this.userAccountsSignal().find((account) => account.coachId === coachId);
  }

  getAssignedUsersCount(roleModelId: string): number {
    return this.userAccountsSignal().filter((acc) => acc.roleModelId === roleModelId).length;
  }

  syncProfile(profile: {
    readonly id: string;
    readonly email: string;
    readonly fullName: string;
    readonly title: string;
    readonly isHeadAdmin: boolean;
    readonly coachId: string | null;
    readonly roleModelId: string | null;
    readonly active: boolean;
  }): void {
    const exists = this.userAccountsSignal().some((item) => item.id === profile.id);
    if (!exists) {
      return;
    }
    const mapped: UserAccount = {
      id: profile.id,
      email: profile.email,
      name: profile.fullName,
      title: profile.title,
      isHeadAdmin: profile.isHeadAdmin,
      coachId: profile.coachId,
      roleModelId: profile.roleModelId,
      active: profile.active,
    };
    this.userAccountsSignal.update((list) =>
      sortUserAccounts(list.map((item) => (item.id === profile.id ? mapped : item))),
    );
  }

  async createRoleModel(payload: RoleModelPayload): Promise<ActionResult> {
    try {
      const { data, error } = await this.supabase.client
        .from('role_models')
        .insert({
          name: payload.name.trim(),
          description: payload.description.trim(),
          system_default: false,
          permissions: cloneRolePermissions(payload.permissions),
        })
        .select(ROLE_MODEL_COLUMNS)
        .single();

      if (error || !isRoleModelRow(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося створити модель керування.' };
      }

      const created = mapRoleModelRow(data);
      this.roleModelsSignal.update((list) => sortRoleModels([...list, created]));
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося створити модель керування.'),
      };
    }
  }

  async updateRoleModel(roleModelId: string, payload: RoleModelPayload): Promise<ActionResult> {
    try {
      const { data, error } = await this.supabase.client
        .from('role_models')
        .update({
          name: payload.name.trim(),
          description: payload.description.trim(),
          permissions: cloneRolePermissions(payload.permissions),
        })
        .eq('id', roleModelId)
        .select(ROLE_MODEL_COLUMNS)
        .single();

      if (error || !isRoleModelRow(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити модель керування.' };
      }

      const updated = mapRoleModelRow(data);
      this.roleModelsSignal.update((list) =>
        sortRoleModels(list.map((item) => (item.id === roleModelId ? updated : item))),
      );
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося оновити модель керування.'),
      };
    }
  }

  async deleteRoleModel(roleModelId: string): Promise<ActionResult> {
    try {
      const { error } = await this.supabase.client
        .from('role_models')
        .delete()
        .eq('id', roleModelId);

      if (error) {
        return { ok: false, error: error.message };
      }

      this.roleModelsSignal.update((list) => list.filter((item) => item.id !== roleModelId));
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося видалити модель керування.'),
      };
    }
  }

  async createUserAccount(payload: UserAccountPayload): Promise<ActionResult> {
    try {
      const { data, error, response } = await this.supabase.invokeFunction<ManageUsersResponse>(
        'manage-users',
        {
          action: 'create',
          email: payload.email.trim().toLowerCase(),
          password: payload.password ?? '',
          name: payload.name.trim(),
          title: payload.title.trim(),
          coachId: payload.coachId,
          roleModelId: payload.roleModelId,
          active: payload.active,
        },
      );

      if (error || !data?.profile || !isUserProfileRow(data.profile)) {
        const message =
          data?.error ??
          (await extractFunctionError(error, response, 'Не вдалося створити користувача.'));
        return { ok: false, error: message };
      }

      const created = mapUserProfileRow(data.profile);
      this.userAccountsSignal.update((list) => sortUserAccounts([...list, created]));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося створити користувача.') };
    }
  }

  async updateUserAccount(accountId: string, payload: UserAccountPayload): Promise<ActionResult> {
    try {
      const { data, error, response } = await this.supabase.invokeFunction<ManageUsersResponse>(
        'manage-users',
        {
          action: 'update',
          userId: accountId,
          email: payload.email.trim().toLowerCase(),
          password: payload.password ?? '',
          name: payload.name.trim(),
          title: payload.title.trim(),
          coachId: payload.coachId,
          roleModelId: payload.roleModelId,
          active: payload.active,
        },
      );

      if (error || !data?.profile || !isUserProfileRow(data.profile)) {
        const message =
          data?.error ??
          (await extractFunctionError(error, response, 'Не вдалося оновити дані користувача.'));
        return { ok: false, error: message };
      }

      const updated = mapUserProfileRow(data.profile);
      this.userAccountsSignal.update((list) =>
        sortUserAccounts(list.map((item) => (item.id === accountId ? updated : item))),
      );
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося оновити дані користувача.'),
      };
    }
  }

  async updateUserProfileFields(accountId: string, patch: UserProfilePatch): Promise<ActionResult> {
    try {
      const { data, error } = await this.supabase.client
        .from('user_profiles')
        .update(patch)
        .eq('id', accountId)
        .select(USER_PROFILE_COLUMNS)
        .single();

      if (error || !isUserProfileRow(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити профіль користувача.' };
      }

      const updated = mapUserProfileRow(data);
      this.userAccountsSignal.update((list) =>
        sortUserAccounts(list.map((item) => (item.id === accountId ? updated : item))),
      );
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        error: extractErrorMessage(err, 'Не вдалося оновити профіль користувача.'),
      };
    }
  }

  async deleteUserAccount(accountId: string): Promise<ActionResult> {
    try {
      const { data, error, response } = await this.supabase.invokeFunction<ManageUsersResponse>(
        'manage-users',
        {
          action: 'delete',
          userId: accountId,
        },
      );

      if (error || data?.error) {
        const message =
          data?.error ??
          (await extractFunctionError(error, response, 'Не вдалося видалити користувача.'));
        return { ok: false, error: message };
      }

      this.userAccountsSignal.update((list) => list.filter((item) => item.id !== accountId));
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося видалити користувача.') };
    }
  }
}
