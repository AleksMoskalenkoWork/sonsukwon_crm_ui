import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { TrainingGroup } from '../models/crm.models';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    auth = TestBed.inject(AuthService);
  });

  it('starts unauthenticated when localStorage is empty', () => {
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.currentUser()).toBeNull();
    expect(auth.canCreateAthlete()).toBe(false);
    expect(auth.isHeadAdmin()).toBe(false);
  });

  it('authenticates head admin and coach with valid demo credentials', () => {
    const adminRes = auth.login('admin@sonsukwon.ua', 'admin123');
    expect(adminRes.ok).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isHeadAdmin()).toBe(true);
    expect(auth.canChangeBelt()).toBe(true);

    const coachRes = auth.login('SAVCHENKO@sonsukwon.ua', 'coach123');
    expect(coachRes.ok).toBe(true);
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.isHeadAdmin()).toBe(false);
    expect(auth.currentCoachId()).toBe('coach-2');
    expect(auth.canChangeBelt()).toBe(false);
    expect(auth.canCreateAthlete()).toBe(true);
  });

  it('rejects invalid credentials', () => {
    const badPass = auth.login('admin@sonsukwon.ua', 'wrong');
    expect(badPass.ok).toBe(false);
    expect(auth.isAuthenticated()).toBe(false);

    const badEmail = auth.login('nobody@sonsukwon.ua', 'admin123');
    expect(badEmail.ok).toBe(false);
    expect(auth.currentUser()).toBeNull();
  });

  it('clears session and revokes permissions on logout', () => {
    auth.login('admin@sonsukwon.ua', 'admin123');
    expect(auth.isAuthenticated()).toBe(true);

    auth.logout();
    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.currentUser()).toBeNull();
    expect(auth.canCreateAthlete()).toBe(false);
    expect(auth.canChangeBelt()).toBe(false);
    expect(localStorage.getItem('sonsukwon_active_user_v1')).toBeNull();
  });

  it('enforces group management, report visibility, and attendance marking permissions', () => {
    const activeGroup: TrainingGroup = {
      id: 'g-1',
      name: 'Група 1',
      coachIds: ['coach-1'],
      athleteIds: ['ath-1'],
      schedule: 'Пн, Ср',
      gymLocation: 'Зал 1',
      ageCategory: '12–15',
      description: '',
      sessionPrice: 200,
      active: true,
    };
    const archivedGroup: TrainingGroup = { ...activeGroup, id: 'g-2', active: false };

    // Unauthenticated
    expect(auth.canManageGroups()).toBe(false);
    expect(auth.canViewAttendanceReport()).toBe(false);
    expect(auth.canMarkAttendanceForGroup(activeGroup)).toBe(false);

    // Head admin
    auth.login('admin@sonsukwon.ua', 'admin123');
    expect(auth.canManageGroups()).toBe(true);
    expect(auth.canViewAttendanceReport()).toBe(true);
    expect(auth.canMarkAttendanceForGroup(activeGroup)).toBe(true);
    expect(auth.canMarkAttendanceForGroup(archivedGroup)).toBe(false);

    // Assigned coach (coach-1)
    auth.login('kovalenko@sonsukwon.ua', 'coach123');
    expect(auth.canManageGroups()).toBe(false);
    expect(auth.canViewAttendanceReport()).toBe(false);
    expect(auth.isAssignedToGroup(activeGroup)).toBe(true);
    expect(auth.canMarkAttendanceForGroup(activeGroup)).toBe(true);
    expect(auth.canMarkAttendanceForGroup(archivedGroup)).toBe(false);

    // Unassigned coach (coach-2)
    auth.login('savchenko@sonsukwon.ua', 'coach123');
    expect(auth.isAssignedToGroup(activeGroup)).toBe(false);
    expect(auth.canMarkAttendanceForGroup(activeGroup)).toBe(false);
  });
});
