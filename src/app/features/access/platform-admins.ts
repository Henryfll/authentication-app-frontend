import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { ApplicationsApi } from '../applications/applications-api';
import { PLATFORM_APP_CODE } from '../applications/application-rules';

/** Atajo a los accesos de `auth-admin` (RF-43): localiza la aplicación de la plataforma y redirige. */
@Component({
  selector: 'app-platform-admins',
  template: `
    @if (error(); as message) {
      <h1>Administradores de la plataforma</h1>
      <p role="alert">{{ message }}</p>
      <button type="button" (click)="find()">Reintentar</button>
    } @else {
      <p role="status">Cargando…</p>
    }
  `,
})
export class PlatformAdmins implements OnInit {
  readonly #apps = inject(ApplicationsApi);
  readonly #router = inject(Router);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.find();
  }

  protected async find(): Promise<void> {
    this.error.set(null);
    try {
      for (let page = 0; ; page++) {
        const result = await this.#apps.list(page);
        const platform = result.content.find((a) => a.code === PLATFORM_APP_CODE);
        if (platform) {
          await this.#router.navigate(['/aplicaciones', platform.id, 'accesos'], { replaceUrl: true });
          return;
        }
        if (page + 1 >= result.totalPages) break;
      }
      this.error.set('No se ha encontrado la aplicación de la plataforma.');
    } catch (e) {
      this.error.set(messageFor(toApiError(e)));
    }
  }
}
