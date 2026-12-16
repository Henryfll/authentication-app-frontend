import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

type Schemas = components['schemas'];
export type Application = Schemas['ApplicationResponse'];
export type ApplicationPage = Schemas['PageResponseApplicationResponse'];
export type CreateApplicationBody = Schemas['CreateApplicationRequest'];
export type UpdateApplicationBody = Schemas['UpdateApplicationRequest'];
export type Client = Schemas['ClientResponse'];
export type CreateClientBody = Schemas['CreateClientRequest'];
export type UpdateClientBody = Schemas['UpdateClientRequest'];

/** Aplicaciones y sus clientes (sección 7.4). `clientId` en las rutas es el UUID interno (campo `id`). */
@Injectable({ providedIn: 'root' })
export class ApplicationsApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  #url(path = ''): string {
    return `${this.#config.config.apiBaseUrl}/api/v1/admin/applications${path}`;
  }
  #app(appId: string, path = ''): string {
    return this.#url(`/${encodeURIComponent(appId)}${path}`);
  }

  list(page: number): Promise<ApplicationPage> {
    return request(this.#http.get<ApplicationPage>(this.#url(), { params: new HttpParams().set('page', page) }));
  }

  get(appId: string): Promise<Application> {
    return request(this.#http.get<Application>(this.#app(appId)));
  }

  create(body: CreateApplicationBody): Promise<Application> {
    return request(this.#http.post<Application>(this.#url(), body));
  }

  update(appId: string, body: UpdateApplicationBody): Promise<Application> {
    return request(this.#http.patch<Application>(this.#app(appId), body));
  }

  listClients(appId: string): Promise<Client[]> {
    return request(this.#http.get<Client[]>(this.#app(appId, '/clients')));
  }

  createClient(appId: string, body: CreateClientBody): Promise<Client> {
    return request(this.#http.post<Client>(this.#app(appId, '/clients'), body));
  }

  updateClient(appId: string, clientUuid: string, body: UpdateClientBody): Promise<Client> {
    return request(this.#http.patch<Client>(this.#app(appId, `/clients/${encodeURIComponent(clientUuid)}`), body));
  }

  /** Devuelve el cliente con el nuevo `clientSecret`, que solo se muestra una vez. */
  rotateSecret(appId: string, clientUuid: string): Promise<Client> {
    return request(
      this.#http.post<Client>(this.#app(appId, `/clients/${encodeURIComponent(clientUuid)}/secret`), null),
    );
  }
}
