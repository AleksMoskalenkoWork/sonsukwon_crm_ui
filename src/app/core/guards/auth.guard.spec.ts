import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../services/auth.service';
import { authGuard, guestGuard, isCrmModuleId, moduleAccessGuard } from './auth.guard';

function createRouteSnapshot(data: Record<string, unknown> = {}): ActivatedRouteSnapshot {
  const snapshot = new ActivatedRouteSnapshot();
  snapshot.data = data;
  return snapshot;
}

function createRouterStateSnapshot(url: string): RouterStateSnapshot {
  return { url, root: new ActivatedRouteSnapshot() };
}

describe('auth.guard', () => {
  let isAuthenticated: boolean;
  let allowedModules: Set<string>;
  let defaultRoute: string;

  beforeEach(() => {
    isAuthenticated = false;
    allowedModules = new Set<string>(['groups']);
    defaultRoute = '/groups';

    const mockAuth = {
      ensureInitialized: vi.fn(async () => undefined),
      isAuthenticated: () => isAuthenticated,
      getDefaultRoute: () => defaultRoute,
      canAccessModule: (moduleId: string) => allowedModules.has(moduleId),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: mockAuth }],
    });
  });

  describe('isCrmModuleId', () => {
    it('accepts valid CRM module IDs', () => {
      expect(isCrmModuleId('dashboard')).toBe(true);
      expect(isCrmModuleId('athletes')).toBe(true);
      expect(isCrmModuleId('groups')).toBe(true);
      expect(isCrmModuleId('coaches')).toBe(true);
      expect(isCrmModuleId('competitions')).toBe(true);
      expect(isCrmModuleId('applications')).toBe(true);
      expect(isCrmModuleId('attestations')).toBe(true);
      expect(isCrmModuleId('ratings')).toBe(true);
      expect(isCrmModuleId('season_best')).toBe(true);
      expect(isCrmModuleId('management')).toBe(true);
    });

    it('rejects invalid or non-string inputs', () => {
      expect(isCrmModuleId('')).toBe(false);
      expect(isCrmModuleId('unknown')).toBe(false);
      expect(isCrmModuleId(null)).toBe(false);
      expect(isCrmModuleId(undefined)).toBe(false);
      expect(isCrmModuleId(123)).toBe(false);
      expect(isCrmModuleId({})).toBe(false);
    });
  });

  describe('authGuard', () => {
    it('allows authenticated users', async () => {
      isAuthenticated = true;
      const result = await TestBed.runInInjectionContext(() =>
        authGuard(createRouteSnapshot(), createRouterStateSnapshot('/dashboard')),
      );
      expect(result).toBe(true);
    });

    it('redirects unauthenticated users to /login with returnUrl', async () => {
      const router = TestBed.inject(Router);
      const result = await TestBed.runInInjectionContext(() =>
        authGuard(createRouteSnapshot(), createRouterStateSnapshot('/athletes')),
      );
      expect(result).toBeInstanceOf(UrlTree);
      if (result instanceof UrlTree) {
        expect(router.serializeUrl(result)).toBe('/login?returnUrl=%2Fathletes');
      }
    });
  });

  describe('guestGuard', () => {
    it('allows unauthenticated users', async () => {
      const result = await TestBed.runInInjectionContext(() =>
        guestGuard(createRouteSnapshot(), createRouterStateSnapshot('/login')),
      );
      expect(result).toBe(true);
    });

    it('redirects authenticated users to default route', async () => {
      isAuthenticated = true;
      defaultRoute = '/dashboard';
      const router = TestBed.inject(Router);
      const result = await TestBed.runInInjectionContext(() =>
        guestGuard(createRouteSnapshot(), createRouterStateSnapshot('/login')),
      );
      expect(result).toBeInstanceOf(UrlTree);
      if (result instanceof UrlTree) {
        expect(router.serializeUrl(result)).toBe('/dashboard');
      }
    });
  });

  describe('moduleAccessGuard', () => {
    it('redirects unauthenticated users to /login', async () => {
      const router = TestBed.inject(Router);
      const result = await TestBed.runInInjectionContext(() =>
        moduleAccessGuard(
          createRouteSnapshot({ module: 'groups' }),
          createRouterStateSnapshot('/groups'),
        ),
      );
      expect(result).toBeInstanceOf(UrlTree);
      if (result instanceof UrlTree) {
        expect(router.serializeUrl(result)).toBe('/login');
      }
    });

    it('allows access when user has permission for module', async () => {
      isAuthenticated = true;
      allowedModules = new Set(['groups', 'athletes']);
      const result = await TestBed.runInInjectionContext(() =>
        moduleAccessGuard(
          createRouteSnapshot({ module: 'athletes' }),
          createRouterStateSnapshot('/athletes'),
        ),
      );
      expect(result).toBe(true);
    });

    it('redirects to default route when module is denied', async () => {
      isAuthenticated = true;
      allowedModules = new Set(['groups']);
      defaultRoute = '/groups';
      const router = TestBed.inject(Router);
      const result = await TestBed.runInInjectionContext(() =>
        moduleAccessGuard(
          createRouteSnapshot({ module: 'management' }),
          createRouterStateSnapshot('/management'),
        ),
      );
      expect(result).toBeInstanceOf(UrlTree);
      if (result instanceof UrlTree) {
        expect(router.serializeUrl(result)).toBe('/groups');
      }
    });

    it('safely allows unknown module data value without unsafe cast', async () => {
      isAuthenticated = true;
      const result = await TestBed.runInInjectionContext(() =>
        moduleAccessGuard(
          createRouteSnapshot({ module: 'nonexistent_module' }),
          createRouterStateSnapshot('/other'),
        ),
      );
      expect(result).toBe(true);
    });
  });
});
