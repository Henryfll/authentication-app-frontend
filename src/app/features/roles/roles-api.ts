import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

type Schemas = components['schemas'];
export type Role = Schemas['RoleResponse'];
export type CreateRoleBody = Schemas['CreateRoleRequest'];

/** Roles de una aplicación (sección 7.4). No se pueden editar ni borrar; solo crear y reemplazar sus permisos. */
@Injectable({ providedIn: 'root' })
export class RolesApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  #url(appId: string, path = ''): string {
    return `${this.#config.config.apiBaseUrl}/api/v1/admin/applications/${encodeURIComponent(appId)}/roles${path}`;
  }

  list(appId: string): Promise<Role[]> {
    return request(this.#http.get<Role[]>(this.#url(appId)));
  }

  create(appId: string, body: CreateRoleBody): Promise<Role> {
    return request(this.#http.post<Role>(this.#url(appId), body));
  }

  /** Reemplaza el conjunto completo de permisos del rol. */
  replacePermissions(appId: string, roleId: string, permissionIds: readonly string[]): Promise<Role> {
    return request(
      this.#http.put<Role>(this.#url(appId, `/${encodeURIComponent(roleId)}/permissions`), { permissionIds }),
    );
  }
}
