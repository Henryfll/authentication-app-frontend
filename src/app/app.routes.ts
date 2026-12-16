import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    title: 'Iniciar sesión',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: 'sin-permisos',
    title: 'Sin permisos',
    canActivate: [authGuard],
    loadComponent: () => import('./features/errors/forbidden').then((m) => m.Forbidden),
  },
  {
    path: '',
    // Toda la consola exige sesión y algún permiso de administración (AUTZ-04).
    canActivate: [authGuard, adminGuard],
    loadComponent: () => import('./features/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Inicio',
        loadComponent: () => import('./features/shell/home').then((m) => m.Home),
      },
      {
        path: 'cuenta',
        title: 'Mi cuenta',
        loadComponent: () => import('./features/account/account').then((m) => m.Account),
      },
      {
        path: 'cuenta/sesiones',
        title: 'Mis sesiones',
        loadComponent: () => import('./features/account/sessions').then((m) => m.Sessions),
      },
    ],
  },
  {
    path: '**',
    title: 'No encontrada',
    loadComponent: () => import('./features/errors/not-found').then((m) => m.NotFound),
  },
];
