import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

export type Me = components['schemas']['MeResponse'];
export type SessionInfo = components['schemas']['SessionResponse'];

/** Endpoints de `/users/me` (sección 7.2). */
@Injectable({ providedIn: 'root' })
export class AccountApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  #url(path: string): string {
    return `${this.#config.config.apiBaseUrl}/api/v1/users/me${path}`;
  }

  me(): Promise<Me> {
    return request(this.#http.get<Me>(this.#url('')));
  }

  changePassword(currentPassword: string, newPassword: string): Promise<void> {
    return request(this.#http.put<void>(this.#url('/password'), { currentPassword, newPassword }));
  }

  sessions(): Promise<SessionInfo[]> {
    return request(this.#http.get<SessionInfo[]>(this.#url('/sessions')));
  }

  revokeSession(sessionId: string): Promise<void> {
    return request(this.#http.delete<void>(this.#url(`/sessions/${encodeURIComponent(sessionId)}`)));
  }
}
