import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

import {
  ActionResult,
  ActiveUser,
  Athlete,
  AttestationCandidate,
  TournamentApplication,
  TrainingGroup,
} from '../models/crm.models';
import {
  createEmptyPermissions,
  CrmModuleId,
  MODULE_ROUTE_MAP,
  RoleModel,
  RoleModulePermissions,
  ROUTE_DISPLAY_ORDER,
  SEASON_MODULES,
} from '../models/rbac.model';
import { formatIsoMonthLocal } from '../utils/attendance.util';
import { extractErrorMessage } from '../utils/error.util';
import { RbacStoreService } from './rbac-store.service';
import { SupabaseService } from './supabase.service';

export interface UserProfile {
  readonly id: string;
  readonly email: string;
  readonly fullName: string;
  readonly title: string;
  readonly isHeadAdmin: boolean;
  readonly coachId: string | null;
  readonly roleModelId: string | null;
  readonly active: boolean;
}

export interface UpdateProfilePayload {
  readonly fullName: string;
  readonly title: string;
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

function isUserProfileRow(value: unknown): value is UserProfileRow {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  return (
    'id' in value &&
    typeof value.id === 'string' &&
    'email' in value &&
    typeof value.email === 'string' &&
    'full_name' in value &&
    typeof value.full_name === 'string' &&
    'title' in value &&
    typeof value.title === 'string' &&
    'is_head_admin' in value &&
    typeof value.is_head_admin === 'boolean' &&
    'coach_id' in value &&
    (typeof value.coach_id === 'string' || value.coach_id === null) &&
    'role_model_id' in value &&
    (typeof value.role_model_id === 'string' || value.role_model_id === null) &&
    'active' in value &&
    typeof value.active === 'boolean'
  );
}

function mapProfileRow(row: UserProfileRow): UserProfile {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    title: row.title,
    isHeadAdmin: row.is_head_admin,
    coachId: row.coach_id,
    roleModelId: row.role_model_id,
    active: row.active,
  };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly rbacStore = inject(RbacStoreService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly profileSignal = signal<UserProfile | null>(null);
  private readonly initializedSignal = signal(false);
  private initPromise: Promise<void> | null = null;

  readonly initialized = this.initializedSignal.asReadonly();
  readonly currentAccount = computed(() => {
    const profile = this.profileSignal();
    if (!profile || !profile.active) {
      return null;
    }
    return profile;
  });

  readonly activeRoleModel = computed<RoleModel | null>(() => {
    const profile = this.currentAccount();
    if (!profile || profile.isHeadAdmin || !profile.roleModelId) {
      return null;
    }
    return this.rbacStore.roleModels().find((model) => model.id === profile.roleModelId) ?? null;
  });

  readonly activePermissions = computed<RoleModulePermissions>(() => {
    const model = this.activeRoleModel();
    return model ? model.permissions : createEmptyPermissions();
  });

  readonly currentUser = computed<ActiveUser | null>(() => {
    const profile = this.currentAccount();
    if (!profile) {
      return null;
    }
    if (profile.isHeadAdmin) {
      return {
        id: profile.id,
        name: profile.fullName,
        role: 'head_admin',
        coachId: null,
        title: profile.title,
        roleModelId: null,
        roleModelName: 'Головний адмін',
      };
    }
    const model = this.activeRoleModel();
    return {
      id: profile.id,
      name: profile.fullName,
      role: profile.coachId ? 'coach' : 'staff',
      coachId: profile.coachId,
      title: profile.title,
      roleModelId: model?.id ?? null,
      roleModelName: model?.name ?? 'Без ролі',
    };
  });

  readonly isAuthenticated = computed(() => this.currentAccount() !== null);
  readonly isHeadAdmin = computed(() => this.currentAccount()?.isHeadAdmin === true);
  readonly currentCoachId = computed(() => this.currentAccount()?.coachId ?? null);

  constructor() {
    const {
      data: { subscription },
    } = this.supabase.client.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        this.profileSignal.set(null);
        this.rbacStore.clear();
        return;
      }
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        void this.refreshProfile(session.user.id);
      }
    });

    this.destroyRef.onDestroy(() => {
      subscription.unsubscribe();
    });
  }

  ensureInitialized(): Promise<void> {
    if (this.initializedSignal()) {
      return Promise.resolve();
    }
    if (!this.initPromise) {
      this.initPromise = this.loadInitialSession();
    }
    return this.initPromise;
  }

  async login(email: string, password: string): Promise<ActionResult> {
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const { data, error } = await this.supabase.signInWithPassword(normalizedEmail, password);
      if (error || !data.user) {
        return { ok: false, error: 'Невірний email або пароль.' };
      }

      const profile = await this.fetchProfile(data.user.id);
      if (!profile || !profile.active) {
        await this.supabase.signOut();
        this.profileSignal.set(null);
        this.rbacStore.clear();
        return { ok: false, error: 'Обліковий запис не знайдено або деактивовано.' };
      }

      await this.rbacStore.loadAll(profile.isHeadAdmin);
      this.profileSignal.set(profile);
      this.initializedSignal.set(true);
      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося виконати вхід.') };
    }
  }

  async logout(): Promise<void> {
    this.profileSignal.set(null);
    this.rbacStore.clear();
    try {
      await this.supabase.signOut();
    } catch {
      // Local profile state is already cleared so user exits cleanly.
    }
  }

  async updateProfile(payload: UpdateProfilePayload): Promise<ActionResult> {
    const account = this.currentAccount();
    if (!account) {
      return { ok: false, error: 'Необхідна авторизація.' };
    }
    const fullName = payload.fullName.trim();
    const title = payload.title.trim();
    if (fullName.length < 2) {
      return { ok: false, error: 'Вкажіть ПІБ (щонайменше 2 символи).' };
    }

    try {
      const { data, error } = await this.supabase.client
        .from('user_profiles')
        .update({ full_name: fullName, title })
        .eq('id', account.id)
        .select('id, email, full_name, title, is_head_admin, coach_id, role_model_id, active')
        .single();

      if (error || !isUserProfileRow(data)) {
        return { ok: false, error: error?.message ?? 'Не вдалося оновити профіль.' };
      }

      const updated = mapProfileRow(data);
      this.profileSignal.set(updated);
      this.rbacStore.syncProfile(updated);

      try {
        await this.supabase.updateUser({ data: { full_name: fullName, title } });
      } catch {
        // Metadata sync is best-effort; profile table is already updated.
      }

      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося оновити профіль.') };
    }
  }

  async updatePassword(newPassword: string): Promise<ActionResult> {
    if (!this.isAuthenticated()) {
      return { ok: false, error: 'Необхідна авторизація.' };
    }
    if (newPassword.length < 6) {
      return { ok: false, error: 'Пароль має містити щонайменше 6 символів.' };
    }

    try {
      const { error } = await this.supabase.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, error: error.message };
      }

      return { ok: true };
    } catch (err: unknown) {
      return { ok: false, error: extractErrorMessage(err, 'Не вдалося змінити пароль.') };
    }
  }

  private async loadInitialSession(): Promise<void> {
    try {
      const { data, error } = await this.supabase.getSession();
      if (error || !data.session?.user) {
        this.profileSignal.set(null);
        this.rbacStore.clear();
        return;
      }
      const profile = await this.fetchProfile(data.session.user.id);
      if (!profile || !profile.active) {
        await this.supabase.signOut();
        this.profileSignal.set(null);
        this.rbacStore.clear();
        return;
      }
      await this.rbacStore.loadAll(profile.isHeadAdmin);
      this.profileSignal.set(profile);
    } catch {
      this.profileSignal.set(null);
      this.rbacStore.clear();
    } finally {
      this.initializedSignal.set(true);
    }
  }

  private async refreshProfile(userId: string): Promise<void> {
    const profile = await this.fetchProfile(userId);
    if (!profile || !profile.active) {
      this.profileSignal.set(null);
      this.rbacStore.clear();
      return;
    }
    await this.rbacStore.loadAll(profile.isHeadAdmin);
    this.profileSignal.set(profile);
  }

  private async fetchProfile(userId: string): Promise<UserProfile | null> {
    try {
      const { data, error } = await this.supabase.client
        .from('user_profiles')
        .select('id, email, full_name, title, is_head_admin, coach_id, role_model_id, active')
        .eq('id', userId)
        .maybeSingle();

      if (error || !isUserProfileRow(data)) {
        return null;
      }
      return mapProfileRow(data);
    } catch {
      return null;
    }
  }

  // --- Module-level access ---

  canAccessModule(moduleId: CrmModuleId): boolean {
    if (!this.isAuthenticated()) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    if (moduleId === 'management') {
      return false;
    }
    return this.activePermissions()[moduleId].enabled;
  }

  canManageAccess(): boolean {
    return this.isHeadAdmin();
  }

  hasAnySeasonModule(): boolean {
    return SEASON_MODULES.some((moduleId) => this.canAccessModule(moduleId));
  }

  getDefaultRoute(): string {
    if (!this.isAuthenticated()) {
      return '/login';
    }
    if (this.isHeadAdmin()) {
      return '/dashboard';
    }
    for (const moduleId of ROUTE_DISPLAY_ORDER) {
      if (this.canAccessModule(moduleId)) {
        return MODULE_ROUTE_MAP[moduleId];
      }
    }
    return '/no-access';
  }

  canAccessUrl(url: string): boolean {
    if (!this.isAuthenticated()) {
      return false;
    }
    const cleanPath = url.split('?')[0]?.split('#')[0] ?? '';
    if (cleanPath === '/no-access') {
      return true;
    }
    for (const moduleId of ROUTE_DISPLAY_ORDER) {
      const routePrefix = MODULE_ROUTE_MAP[moduleId];
      if (cleanPath === routePrefix || cleanPath.startsWith(`${routePrefix}/`)) {
        return this.canAccessModule(moduleId);
      }
    }
    return false;
  }

  // --- Dashboard ---

  hasOwnDashboardScopeOnly(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().dashboard.scope === 'own';
  }

  // --- Athletes ---

  hasOwnAthletesScopeOnly(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().athletes.scope === 'own';
  }

  canViewAthlete(athlete: Athlete): boolean {
    if (!this.canAccessModule('athletes')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().athletes;
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete.coachId === coachId);
  }

  canCreateAthlete(): boolean {
    if (!this.canAccessModule('athletes')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().athletes;
    if (!perms.create) {
      return false;
    }
    if (perms.scope === 'own' && !perms.reassignCoach) {
      return Boolean(this.currentCoachId());
    }
    return true;
  }

  canEditAthlete(athlete: Athlete): boolean {
    if (!this.canAccessModule('athletes')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().athletes;
    if (!perms.edit) {
      return false;
    }
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete.coachId === coachId);
  }

  canChangeBelt(): boolean {
    if (!this.canAccessModule('athletes')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().athletes.changeBelt;
  }

  canReassignAthleteCoach(): boolean {
    if (!this.canAccessModule('athletes')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().athletes.reassignCoach;
  }

  canDeleteAthlete(): boolean {
    if (!this.canAccessModule('athletes')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().athletes.delete;
  }

  // --- Coaches ---

  canViewCoachRatings(): boolean {
    if (!this.canAccessModule('coaches')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().coaches.viewRatings;
  }

  canViewCoachProfiles(): boolean {
    if (!this.canAccessModule('coaches')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().coaches.viewProfiles;
  }

  canManageCoaches(): boolean {
    if (!this.canAccessModule('coaches')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().coaches.manage;
  }

  // --- Competitions ---

  canManageCompetitions(): boolean {
    if (!this.canAccessModule('competitions')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().competitions.manage;
  }

  canManageCompetitionResults(): boolean {
    if (!this.canAccessModule('competitions')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().competitions.manageResults;
  }

  // --- Applications ---

  hasOwnApplicationsScopeOnly(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().applications.scope === 'own';
  }

  canViewApplication(application: TournamentApplication, athlete?: Athlete): boolean {
    if (!this.canAccessModule('applications')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().applications;
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    if (!coachId) {
      return false;
    }
    return application.submittedByCoachId === coachId || athlete?.coachId === coachId;
  }

  canSubmitApplications(): boolean {
    if (!this.canAccessModule('applications')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().applications.submit;
  }

  canSubmitApplicationFor(athlete: Athlete): boolean {
    if (!this.canSubmitApplications() || !athlete.active) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().applications;
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete.coachId === coachId);
  }

  canApproveApplications(): boolean {
    if (!this.canAccessModule('applications')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().applications.approve;
  }

  canWithdrawApplication(application: TournamentApplication, athlete?: Athlete): boolean {
    if (!this.canAccessModule('applications')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().applications;
    if (perms.approve) {
      return true;
    }
    if (!perms.withdraw || application.status !== 'pending') {
      return false;
    }
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(
      coachId && (application.submittedByCoachId === coachId || athlete?.coachId === coachId),
    );
  }

  // --- Attestations ---

  canViewAttestationCandidate(athlete?: Athlete): boolean {
    if (!this.canAccessModule('attestations')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().attestations;
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete && athlete.coachId === coachId);
  }

  canManageAttestationSessions(): boolean {
    if (!this.canAccessModule('attestations')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().attestations.manageSessions;
  }

  canAddAttestationCandidate(): boolean {
    if (!this.canAccessModule('attestations')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().attestations.addCandidate;
  }

  canAddAttestationCandidateFor(athlete: Athlete): boolean {
    if (!this.canAddAttestationCandidate() || !athlete.active) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().attestations;
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete.coachId === coachId);
  }

  canEvaluateAttestation(): boolean {
    if (!this.canAccessModule('attestations')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().attestations.evaluate;
  }

  canRemoveAttestationCandidate(candidate: AttestationCandidate, athlete?: Athlete): boolean {
    if (!this.canAccessModule('attestations')) {
      return false;
    }
    if (this.isHeadAdmin() || this.activePermissions().attestations.evaluate) {
      return true;
    }
    if (!athlete || candidate.outcome !== 'registered') {
      return false;
    }
    const perms = this.activePermissions().attestations;
    if (!perms.addCandidate) {
      return false;
    }
    if (perms.scope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete.coachId === coachId);
  }

  // --- Ratings & Season Best ---

  hasOwnRatingsScopeOnly(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().ratings.scope === 'own';
  }

  canApproveSeasonRating(): boolean {
    if (!this.canAccessModule('season_best')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().season_best.approve;
  }

  // --- Groups & Attendance ---

  hasOwnGroupsScopeOnly(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().groups.groupsScope === 'own';
  }

  hasOwnGroupStudentsScopeOnly(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().groups.studentsScope === 'own';
  }

  isAttendanceRestrictedToCurrentMonth(): boolean {
    if (this.isHeadAdmin()) {
      return false;
    }
    return this.activePermissions().groups.attendancePeriod === 'current_month';
  }

  canManageGroups(): boolean {
    if (!this.canAccessModule('groups')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().groups.manageGroups;
  }

  canViewAttendanceReport(): boolean {
    if (!this.canAccessModule('groups')) {
      return false;
    }
    return this.isHeadAdmin() || this.activePermissions().groups.viewReport;
  }

  isAssignedToGroup(group: TrainingGroup): boolean {
    const coachId = this.currentCoachId();
    return Boolean(coachId && group.coachIds.includes(coachId));
  }

  canViewGroup(group: TrainingGroup): boolean {
    if (!this.canAccessModule('groups')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().groups;
    if (perms.groupsScope === 'all') {
      return true;
    }
    return this.isAssignedToGroup(group);
  }

  canViewAthleteInGroup(athlete: Athlete): boolean {
    if (!this.canAccessModule('groups')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().groups;
    if (perms.studentsScope === 'all') {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && athlete.coachId === coachId);
  }

  canMarkAttendanceInMonth(month: string): boolean {
    if (!this.canAccessModule('groups')) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().groups;
    if (!perms.markAttendance) {
      return false;
    }
    if (perms.attendancePeriod === 'any_month') {
      return true;
    }
    return month === formatIsoMonthLocal();
  }

  canMarkAttendanceForGroup(group: TrainingGroup, month?: string): boolean {
    if (!this.canAccessModule('groups') || !group.active) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().groups;
    if (!perms.markAttendance) {
      return false;
    }
    if (perms.groupsScope === 'own' && !this.isAssignedToGroup(group)) {
      return false;
    }
    if (month !== undefined && !this.canMarkAttendanceInMonth(month)) {
      return false;
    }
    return true;
  }

  canMarkAttendanceForAthleteInGroup(
    group: TrainingGroup,
    athlete: Athlete,
    month: string,
  ): boolean {
    return this.canMarkAttendanceForGroup(group, month) && this.canViewAthleteInGroup(athlete);
  }

  canEditAttendanceAmounts(group: TrainingGroup, month?: string): boolean {
    if (!this.canAccessModule('groups') || !group.active) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const perms = this.activePermissions().groups;
    if (!perms.editAmounts) {
      return false;
    }
    if (perms.groupsScope === 'own' && !this.isAssignedToGroup(group)) {
      return false;
    }
    if (month !== undefined && perms.attendancePeriod === 'current_month') {
      return month === formatIsoMonthLocal();
    }
    return true;
  }
}
