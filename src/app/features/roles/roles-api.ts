import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

export type Role = components['schemas']['RoleResponse'];

/** Roles de una aplicación (sección 7.4). Aquí solo la lectura; la gestión llega en F4. */
@Injectable({ providedIn: 'root' })
export class RolesApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  list(appId: string): Promise<Role[]> {
    return request(
      this.#http.get<Role[]>(
        `${this.#config.config.apiBaseUrl}/api/v1/admin/applications/${encodeURIComponent(appId)}/roles`,
      ),
    );
  }
}
