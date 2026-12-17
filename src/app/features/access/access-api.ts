import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { toApiError } from '../../core/api/problem';
import { AppConfigService } from '../../core/config/app-config';

type Schemas = components['schemas'];
export type Access = Schemas['AccessResponse'];
export type AccessPage = Schemas['PageResponseAccessResponse'];
export type AccessStatus = Access['status'];
export type GrantAccessBody = Schemas['GrantAccessRequest'];

export const ACCESS_STATUSES: readonly AccessStatus[] = ['ACTIVE', 'SUSPENDED', 'REVOKED'];

/** Endpoints de accesos (sección 7.5). */
@Injectable({ providedIn: 'root' })
export class AccessApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  #app(appId: string, path = ''): string {
    return `${this.#config.config.apiBaseUrl}/api/v1/admin/applications/${encodeURIComponent(appId)}/access${path}`;
  }

  /** Accesos de un usuario a todas las aplicaciones. No paginado. */
  listForUser(userId: string): Promise<Access[]> {
    return request(
      this.#http.get<Access[]>(
        `${this.#config.config.apiBaseUrl}/api/v1/admin/users/${encodeURIComponent(userId)}/access`,
      ),
    );
  }

  get(appId: string, userId: string): Promise<Access> {
    return request(this.#http.get<Access>(this.#app(appId, `/${encodeURIComponent(userId)}`)));
  }

  listForApplication(appId: string, status: AccessStatus | null, page: number): Promise<AccessPage> {
    let params = new HttpParams().set('page', page);
    if (status) params = params.set('status', status);
    return request(this.#http.get<AccessPage>(this.#app(appId), { params }));
  }

  /** Concede o reemplaza el acceso: `201` si es nuevo, `200` si ya existía. */
  async grant(appId: string, userId: string, body: GrantAccessBody): Promise<{ access: Access; created: boolean }> {
    try {
      const response = await firstValueFrom(
        this.#http.put<Access>(this.#app(appId, `/${encodeURIComponent(userId)}`), body, { observe: 'response' }),
      );
      return { access: response.body as Access, created: response.status === 201 };
    } catch (error) {
      throw toApiError(error);
    }
  }

  /** El acceso pasa a `REVOKED`; no se borra. */
  revoke(appId: string, userId: string): Promise<void> {
    return request(this.#http.delete<void>(this.#app(appId, `/${encodeURIComponent(userId)}`)));
  }
}
