import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ADMIN_PERMISSIONS } from './permissions';
import { AuthService } from './auth.service';

/** Solo usuarios con sesión; si no, al login recordando la ruta de destino (RF-03). */
export const authGuard: CanActivateFn = (_route, state) => {
  const router = inject(Router);
  return (
    inject(AuthService).isAuthenticated() ||
    router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })
  );
};

/** El login no se muestra a quien ya tiene sesión. */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return !inject(AuthService).isAuthenticated() || router.createUrlTree(['/']);
};

/** Exige alguno de los permisos; si no, a «Sin permisos» (no al login) (AUTZ-02). */
export const permissionGuard =
  (...permissions: readonly string[]): CanActivateFn =>
  () => {
    const router = inject(Router);
    return inject(AuthService).hasAnyPermission(permissions) || router.createUrlTree(['/sin-permisos']);
  };

/** Cualquier permiso de administración; sin ninguno se ve «Sin permisos» (AUTZ-04). */
export const adminGuard: CanActivateFn = permissionGuard(...ADMIN_PERMISSIONS);
