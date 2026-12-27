import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { CrmModuleId } from '../models/rbac.model';
import { AuthService } from '../services/auth.service';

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
  const requiredModule = route.data['module'] as CrmModuleId | undefined;
  if (!requiredModule || auth.canAccessModule(requiredModule)) {
    return true;
  }
  return router.createUrlTree([auth.getDefaultRoute()]);
};
