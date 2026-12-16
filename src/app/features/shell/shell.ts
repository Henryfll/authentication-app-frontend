import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <header class="bar">
      <strong>Consola de administración</strong>
      <nav aria-label="Principal">
        <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Inicio</a>
        @if (auth.hasPermission('applications:read')) {
          <a routerLink="/aplicaciones" routerLinkActive="active">Aplicaciones</a>
        }
        @if (auth.hasPermission('users:read')) {
          <a routerLink="/usuarios" routerLinkActive="active">Usuarios</a>
        }
        @if (auth.hasPermission('access:read') && auth.hasPermission('applications:read')) {
          <a routerLink="/administradores" routerLinkActive="active">Administradores</a>
        }
        @if (auth.hasPermission('audit:read')) {
          <a routerLink="/auditoria" routerLinkActive="active">Auditoría</a>
        }
        <a routerLink="/cuenta" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Mi cuenta</a>
        <a routerLink="/cuenta/sesiones" routerLinkActive="active">Mis sesiones</a>
      </nav>
      <span class="spacer"></span>
      <span>{{ auth.claims()?.email }}</span>
      <button type="button" (click)="logout()">Cerrar sesión</button>
    </header>
    <main>
      <router-outlet />
    </main>
  `,
  styles: `
    .bar {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 0.75rem 1.5rem;
      background: #fff;
      border-bottom: 1px solid #d0d5dd;
    }
    nav {
      display: flex;
      gap: 1rem;
      margin-left: 1rem;
    }
    nav a {
      color: #1849a9;
      text-decoration: none;
    }
    nav a.active {
      font-weight: 700;
      text-decoration: underline;
    }
    .spacer {
      flex: 1;
    }
    main {
      padding: 1.5rem;
    }
  `,
})
export class Shell {
  protected readonly auth = inject(AuthService);
  readonly #router = inject(Router);

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.#router.navigateByUrl('/login');
  }
}
