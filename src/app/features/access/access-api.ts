import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

export type Access = components['schemas']['AccessResponse'];

/** Endpoints de accesos (sección 7.5). */
@Injectable({ providedIn: 'root' })
export class AccessApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  /** Accesos de un usuario a todas las aplicaciones. No paginado. */
  listForUser(userId: string): Promise<Access[]> {
    return request(
      this.#http.get<Access[]>(
        `${this.#config.config.apiBaseUrl}/api/v1/admin/users/${encodeURIComponent(userId)}/access`,
      ),
    );
  }
}
