import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet],
  template: `
    <header class="bar">
      <strong>Consola de administración</strong>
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
