import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard, permissionGuard } from './core/auth/auth.guards';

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
        path: 'usuarios',
        title: 'Usuarios',
        canActivate: [permissionGuard('users:read')],
        loadComponent: () => import('./features/users/user-list').then((m) => m.UserList),
      },
      {
        path: 'usuarios/nuevo',
        title: 'Crear usuario',
        canActivate: [permissionGuard('users:write')],
        loadComponent: () => import('./features/users/user-create').then((m) => m.UserCreate),
      },
      {
        path: 'usuarios/:userId',
        title: 'Detalle de usuario',
        canActivate: [permissionGuard('users:read')],
        loadComponent: () => import('./features/users/user-detail').then((m) => m.UserDetail),
      },
      {
        path: 'aplicaciones',
        title: 'Aplicaciones',
        canActivate: [permissionGuard('applications:read')],
        loadComponent: () => import('./features/applications/app-list').then((m) => m.AppList),
      },
      {
        path: 'aplicaciones/nueva',
        title: 'Crear aplicación',
        canActivate: [permissionGuard('applications:write')],
        loadComponent: () => import('./features/applications/app-create').then((m) => m.AppCreate),
      },
      {
        path: 'aplicaciones/:appId',
        title: 'Detalle de aplicación',
        canActivate: [permissionGuard('applications:read')],
        loadComponent: () => import('./features/applications/app-detail').then((m) => m.AppDetail),
      },
      {
        path: 'aplicaciones/:appId/roles',
        title: 'Roles y permisos',
        canActivate: [permissionGuard('applications:read')],
        loadComponent: () => import('./features/roles/app-roles').then((m) => m.AppRoles),
      },
      {
        path: 'aplicaciones/:appId/accesos',
        title: 'Accesos',
        canActivate: [permissionGuard('access:read')],
        loadComponent: () => import('./features/access/app-access').then((m) => m.AppAccess),
      },
      {
        path: 'administradores',
        title: 'Administradores de la plataforma',
        canActivate: [permissionGuard('access:read')],
        loadComponent: () => import('./features/access/platform-admins').then((m) => m.PlatformAdmins),
      },
      {
        path: 'aplicaciones/:appId/clientes/nuevo',
        title: 'Nuevo cliente',
        canActivate: [permissionGuard('applications:write')],
        loadComponent: () => import('./features/applications/client-form').then((m) => m.ClientForm),
      },
      {
        path: 'aplicaciones/:appId/clientes/:clientId',
        title: 'Editar cliente',
        canActivate: [permissionGuard('applications:write')],
        loadComponent: () => import('./features/applications/client-form').then((m) => m.ClientForm),
      },
      {
        path: 'auditoria',
        title: 'Auditoría',
        canActivate: [permissionGuard('audit:read')],
        loadComponent: () => import('./features/audit/audit-log').then((m) => m.AuditLog),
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
