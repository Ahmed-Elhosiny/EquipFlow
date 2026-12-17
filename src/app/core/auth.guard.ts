import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role } from './models';

export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};

/** Blocks a route unless the signed-in user holds one of the given roles. */
export function roleGuard(roles: Role[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);

    if (!auth.isAuthenticated()) {
      return router.createUrlTree(['/login']);
    }

    const role = auth.role();
    return role && roles.includes(role) ? true : router.createUrlTree([auth.landingRoute()]);
  };
}

/**
 * Diagnosis is the front page, and only the AI roles may run it.
 * A supervisor may open it with `?workOrder=<id>` to decide on the work order a run produced,
 * because approving is a supervisor action and the API refuses to run analysis for that role.
 */
export const diagnoseGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.isAuthenticated()) {
    return router.createUrlTree(['/login']);
  }

  if (auth.canUseAi()) {
    return true;
  }

  const workOrder = route.queryParamMap.get('workOrder');
  if (auth.isSupervisor() && workOrder) {
    return true;
  }

  return router.createUrlTree([auth.landingRoute()]);
};
