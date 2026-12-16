import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

type Schemas = components['schemas'];
export type Permission = Schemas['PermissionResponse'];
export type CreatePermissionBody = Schemas['CreatePermissionRequest'];

/** Catálogo de permisos de una aplicación (sección 7.4). Solo lista y alta; no hay GET individual. */
@Injectable({ providedIn: 'root' })
export class PermissionsApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  #url(appId: string): string {
    return `${this.#config.config.apiBaseUrl}/api/v1/admin/applications/${encodeURIComponent(appId)}/permissions`;
  }

  list(appId: string): Promise<Permission[]> {
    return request(this.#http.get<Permission[]>(this.#url(appId)));
  }

  create(appId: string, body: CreatePermissionBody): Promise<Permission> {
    return request(this.#http.post<Permission>(this.#url(appId), body));
  }
}
