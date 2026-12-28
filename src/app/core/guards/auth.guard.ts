import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { CrmModuleId } from '../models/rbac.model';
import { AuthService } from '../services/auth.service';

const VALID_MODULE_IDS: ReadonlySet<string> = new Set<CrmModuleId>([
  'dashboard',
  'athletes',
  'groups',
  'coaches',
  'competitions',
  'applications',
  'attestations',
  'ratings',
  'season_best',
  'management',
]);

export function isCrmModuleId(value: unknown): value is CrmModuleId {
  return typeof value === 'string' && VALID_MODULE_IDS.has(value);
}

export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  if (auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  if (!auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree([auth.getDefaultRoute()]);
};

export const moduleAccessGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.ensureInitialized();
  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }
  const rawModule: unknown = route.data['module'];
  const requiredModule = isCrmModuleId(rawModule) ? rawModule : undefined;
  if (!requiredModule || auth.canAccessModule(requiredModule)) {
    return true;
  }
  return router.createUrlTree([auth.getDefaultRoute()]);
};
