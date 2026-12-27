import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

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
});
