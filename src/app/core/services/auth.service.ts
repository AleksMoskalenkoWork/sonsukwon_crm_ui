import { computed, Injectable, signal } from '@angular/core';

import {
  ActionResult,
  ActiveUser,
  Athlete,
  Coach,
  TournamentApplication,
  TrainingGroup,
} from '../models/crm.models';

const ACTIVE_USER_STORAGE_KEY = 'sonsukwon_active_user_v1';

export const HEAD_ADMIN_USER: ActiveUser = {
  id: 'head-admin',
  name: 'Сергій Герасименко',
  role: 'head_admin',
  coachId: null,
  title: 'Головний адмін · V Дан',
};

export interface DemoAccount {
  readonly email: string;
  readonly password: string;
  readonly user: ActiveUser;
  readonly description: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    email: 'admin@sonsukwon.ua',
    password: 'admin123',
    user: HEAD_ADMIN_USER,
    description: 'Повний доступ: тренери, пояси, атестація, турніри, рейтинг сезону',
  },
  {
    email: 'kovalenko@sonsukwon.ua',
    password: 'coach123',
    user: {
      id: 'user-coach-1',
      name: 'Дмитро Коваленко',
      role: 'coach',
      coachId: 'coach-1',
      title: 'Тренер · 4 Дан',
    },
    description: 'Лише власні спортсмени (без права змінювати пояс)',
  },
  {
    email: 'savchenko@sonsukwon.ua',
    password: 'coach123',
    user: {
      id: 'user-coach-2',
      name: 'Ірина Савченко',
      role: 'coach',
      coachId: 'coach-2',
      title: 'Тренер · 3 Дан',
    },
    description: 'Лише власні спортсмени (без права змінювати пояс)',
  },
  {
    email: 'bondarenko@sonsukwon.ua',
    password: 'coach123',
    user: {
      id: 'user-coach-3',
      name: 'Максим Бондаренко',
      role: 'coach',
      coachId: 'coach-3',
      title: 'Тренер · 2 Дан',
    },
    description: 'Лише власні спортсмени (без права змінювати пояс)',
  },
];

function isActiveUser(value: unknown): value is ActiveUser {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('id' in value) ||
    !('name' in value) ||
    !('role' in value) ||
    !('coachId' in value) ||
    !('title' in value)
  ) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.role === 'head_admin' || value.role === 'coach') &&
    (typeof value.coachId === 'string' || value.coachId === null) &&
    typeof value.title === 'string'
  );
}

function loadSavedUser(): ActiveUser | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    const raw = localStorage.getItem(ACTIVE_USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed: unknown = JSON.parse(raw);
    return isActiveUser(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly userSignal = signal<ActiveUser | null>(loadSavedUser());

  readonly currentUser = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => this.userSignal() !== null);
  readonly isHeadAdmin = computed(() => this.userSignal()?.role === 'head_admin');
  readonly currentCoachId = computed(() => this.userSignal()?.coachId ?? null);

  login(email: string, password: string): ActionResult {
    const normalizedEmail = email.trim().toLowerCase();
    const match = DEMO_ACCOUNTS.find(
      (account) =>
        account.email.toLowerCase() === normalizedEmail && account.password === password,
    );
    if (!match) {
      return { ok: false, error: 'Невірний email або пароль.' };
    }
    this.setUser(match.user);
    return { ok: true };
  }

  logout(): void {
    this.userSignal.set(null);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(ACTIVE_USER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }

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
    if (!this.isAuthenticated()) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    return athlete.coachId === this.currentCoachId();
  }

  canCreateAthlete(): boolean {
    return this.isAuthenticated();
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
    if (!this.isAuthenticated() || !athlete.active) {
      return false;
    }
    return this.isHeadAdmin() || athlete.coachId === this.currentCoachId();
  }

  canWithdrawApplication(application: TournamentApplication): boolean {
    if (!this.isAuthenticated()) {
      return false;
    }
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

  canManageGroups(): boolean {
    return this.isHeadAdmin();
  }

  canViewAttendanceReport(): boolean {
    return this.isHeadAdmin();
  }

  isAssignedToGroup(group: TrainingGroup): boolean {
    const coachId = this.currentCoachId();
    return Boolean(coachId && group.coachIds.includes(coachId));
  }

  canMarkAttendanceForGroup(group: TrainingGroup): boolean {
    if (!this.isAuthenticated() || !group.active) {
      return false;
    }
    if (this.isHeadAdmin()) {
      return true;
    }
    const coachId = this.currentCoachId();
    return Boolean(coachId && group.coachIds.includes(coachId));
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
