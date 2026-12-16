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
    canActivate: [authGuard],
    loadComponent: () => import('./features/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Inicio',
        canActivate: [adminGuard],
        loadComponent: () => import('./features/shell/home').then((m) => m.Home),
      },
    ],
  },
  {
    path: '**',
    title: 'No encontrada',
    loadComponent: () => import('./features/errors/not-found').then((m) => m.NotFound),
  },
];
