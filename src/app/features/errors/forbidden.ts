import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-forbidden',
  template: `
    <main class="page">
      <h1>Sin permisos</h1>
      <p>Tu cuenta no tiene permisos de administración. Contacta con un administrador.</p>
      <button type="button" (click)="logout()">Cerrar sesión</button>
    </main>
  `,
  styles: `
    .page {
      max-width: 32rem;
      margin: 4rem auto;
      padding: 0 1rem;
    }
  `,
})
export class Forbidden {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);

  protected async logout(): Promise<void> {
    await this.#auth.logout();
    await this.#router.navigateByUrl('/login');
  }
}
