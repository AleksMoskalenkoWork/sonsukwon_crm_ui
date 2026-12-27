import { computed, Injectable, signal } from '@angular/core';

import { ActiveUser, Athlete, Coach, TournamentApplication } from '../models/crm.models';

const ACTIVE_USER_STORAGE_KEY = 'sonsukwon_active_user_v1';

export const HEAD_ADMIN_USER: ActiveUser = {
  id: 'head-admin',
  name: 'Олександр Москаленко',
  role: 'head_admin',
  coachId: null,
  title: 'Головний адмін · V Дан',
};

function isActiveUser(value: unknown): value is ActiveUser {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record['id'] === 'string' &&
    typeof record['name'] === 'string' &&
    (record['role'] === 'head_admin' || record['role'] === 'coach') &&
    (typeof record['coachId'] === 'string' || record['coachId'] === null) &&
    typeof record['title'] === 'string'
  );
}

function loadSavedUser(): ActiveUser {
  try {
    if (typeof localStorage === 'undefined') {
      return HEAD_ADMIN_USER;
    }
    const raw = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (!raw) {
      return HEAD_ADMIN_USER;
    }
    const parsed: unknown = JSON.parse(raw);
    return isActiveUser(parsed) ? parsed : HEAD_ADMIN_USER;
  } catch {
    return HEAD_ADMIN_USER;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly userSignal = signal<ActiveUser>(loadSavedUser());

  readonly currentUser = this.userSignal.asReadonly();
  readonly isHeadAdmin = computed(() => this.userSignal().role === 'head_admin');
  readonly currentCoachId = computed(() => this.userSignal().coachId);

  switchToHeadAdmin(): void {
    this.setUser(HEAD_ADMIN_USER);
  }

  switchToCoach(coach: Coach): void {
    this.setUser({
      id: `user-${coach.id}`,
      name: coach.fullName,
      role: 'coach',
      coachId: coach.id,
      title: `Тренер · ${coach.beltRank.replace('_dan', ' Дан').replace('_gup', ' куп')}`,
    });
  }

  canEditAthlete(athlete: Athlete): boolean {
    if (this.isHeadAdmin()) {
      return true;
    }
    return athlete.coachId === this.currentCoachId();
  }

  canCreateAthlete(): boolean {
    return true;
  }

  canChangeBelt(): boolean {
    return this.isHeadAdmin();
  }

  canDeleteAthlete(): boolean {
    return this.isHeadAdmin();
  }

  canManageCoaches(): boolean {
    return this.isHeadAdmin();
  }

  canManageCompetitions(): boolean {
    return this.isHeadAdmin();
  }

  canApproveApplications(): boolean {
    return this.isHeadAdmin();
  }

  canSubmitApplicationFor(athlete: Athlete): boolean {
    if (!athlete.active) {
      return false;
    }
    return this.isHeadAdmin() || athlete.coachId === this.currentCoachId();
  }

  canWithdrawApplication(application: TournamentApplication): boolean {
    if (application.status !== 'pending') {
      return this.isHeadAdmin();
    }
    return this.isHeadAdmin() || application.submittedByCoachId === this.currentCoachId();
  }

  canManageAttestationSessions(): boolean {
    return this.isHeadAdmin();
  }

  canEvaluateAttestation(): boolean {
    return this.isHeadAdmin();
  }

  canApproveSeasonRating(): boolean {
    return this.isHeadAdmin();
  }

  private setUser(user: ActiveUser): void {
    this.userSignal.set(user);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(ACTIVE_USER_STORAGE_KEY, JSON.stringify(user));
      }
    } catch {
      // Ignore storage quota errors in restricted environments.
    }
  }
}
