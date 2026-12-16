import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

export type User = components['schemas']['UserResponse'];
export type UserPage = components['schemas']['PageResponseUserResponse'];
export type UserStatus = User['status'];
export type CreateUserBody = components['schemas']['CreateUserRequest'];

export const USER_STATUSES: readonly UserStatus[] = ['ACTIVE', 'LOCKED', 'DISABLED'];

export interface UserFilters {
  readonly email: string;
  readonly status: UserStatus | null;
  readonly page: number;
}

/** Endpoints de administración de usuarios (sección 7.3). */
@Injectable({ providedIn: 'root' })
export class UsersApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  #url(path = ''): string {
    return `${this.#config.config.apiBaseUrl}/api/v1/admin/users${path}`;
  }

  list(filters: UserFilters): Promise<UserPage> {
    let params = new HttpParams().set('page', filters.page);
    if (filters.email) params = params.set('email', filters.email);
    if (filters.status) params = params.set('status', filters.status);
    return request(this.#http.get<UserPage>(this.#url(), { params }));
  }

  get(userId: string): Promise<User> {
    return request(this.#http.get<User>(this.#url(`/${encodeURIComponent(userId)}`)));
  }

  changeStatus(userId: string, status: UserStatus): Promise<User> {
    return request(this.#http.patch<User>(this.#url(`/${encodeURIComponent(userId)}/status`), { status }));
  }

  resetPassword(userId: string, newPassword: string): Promise<void> {
    return request(this.#http.put<void>(this.#url(`/${encodeURIComponent(userId)}/password`), { newPassword }));
  }

  create(body: CreateUserBody): Promise<User> {
    return request(this.#http.post<User>(this.#url(), body));
  }
}
