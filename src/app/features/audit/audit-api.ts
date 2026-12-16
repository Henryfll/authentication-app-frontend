import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { components } from '../../../api/schema';
import { request } from '../../core/api/api';
import { AppConfigService } from '../../core/config/app-config';

type Schemas = components['schemas'];
export type AuditEvent = Schemas['AuditEventResponse'];
export type AuditPage = Schemas['PageResponseAuditEventResponse'];
export type AuditEventType = AuditEvent['type'];

export interface AuditFilters {
  readonly type: AuditEventType | null;
  readonly userId: string;
  readonly applicationId: string;
  /** ISO 8601, inclusivo. */
  readonly from: string;
  /** ISO 8601, exclusivo. */
  readonly to: string;
  readonly page: number;
}

/** Registro de auditoría (sección 7.6): más reciente primero. */
@Injectable({ providedIn: 'root' })
export class AuditApi {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);

  search(filters: AuditFilters): Promise<AuditPage> {
    let params = new HttpParams().set('page', filters.page);
    const optional: [string, string | null][] = [
      ['type', filters.type],
      ['userId', filters.userId],
      ['applicationId', filters.applicationId],
      ['from', filters.from],
      ['to', filters.to],
    ];
    for (const [name, value] of optional) if (value) params = params.set(name, value);
    return request(
      this.#http.get<AuditPage>(`${this.#config.config.apiBaseUrl}/api/v1/admin/audit-events`, { params }),
    );
  }
}
