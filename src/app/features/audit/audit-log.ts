import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { Application, ApplicationsApi } from '../applications/applications-api';
import { UsersApi } from '../users/users-api';
import { AuditApi, AuditEvent, AuditEventType, AuditPage } from './audit-api';
import { AUDIT_TYPES, auditTypeLabel, formatDetails, loginFailedReason } from './audit-labels';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Registro de auditoría (RF-50) y detalle de un evento (RF-51). */
@Component({
  selector: 'app-audit-log',
  imports: [DatePipe],
  templateUrl: './audit-log.html',
  styleUrl: './audit-log.scss',
})
export class AuditLog implements OnInit {
  readonly #api = inject(AuditApi);
  readonly #users = inject(UsersApi);
  readonly #apps = inject(ApplicationsApi);
  readonly #auth = inject(AuthService);
  /** Las respuestas que llegan tarde (filtros cambiados mientras cargaba) se descartan. */
  #sequence = 0;

  protected readonly canReadUsers = this.#auth.hasPermission('users:read');
  protected readonly canReadApps = this.#auth.hasPermission('applications:read');
  protected readonly types = AUDIT_TYPES;
  protected readonly typeLabel = auditTypeLabel;

  protected readonly type = signal<AuditEventType | null>(null);
  protected readonly userId = signal('');
  protected readonly applicationId = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly page = signal(0);

  protected readonly result = signal<AuditPage | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly applications = signal<readonly Application[]>([]);
  protected readonly emails = signal<Readonly<Record<string, string>>>({});
  protected readonly selected = signal<AuditEvent | null>(null);
  protected readonly copied = signal<string | null>(null);

  protected readonly userIdInvalid = computed(() => !!this.userId().trim() && !UUID.test(this.userId().trim()));
  protected readonly rangeInvalid = computed(
    () => !!this.from() && !!this.to() && new Date(this.to()) <= new Date(this.from()),
  );
  protected readonly detailText = computed(() => formatDetails(this.selected()?.details ?? {}));
  protected readonly failReason = computed(() => {
    const event = this.selected();
    const reason = event?.type === 'LOGIN_FAILED' ? event.details['reason'] : null;
    return typeof reason === 'string' ? loginFailedReason(reason) : null;
  });

  ngOnInit(): void {
    if (this.canReadApps) void this.loadApplications();
    void this.load();
  }

  async loadApplications(): Promise<void> {
    try {
      this.applications.set((await this.#apps.list(0)).content);
    } catch {
      // Sin la lista el filtro por aplicación cae al identificador.
    }
  }

  protected appName(id: string | null): string {
    if (!id) return '—';
    return this.applications().find((a) => a.id === id)?.code ?? id;
  }

  protected userName(id: string | null): string {
    if (!id) return '—';
    return this.emails()[id] ?? id;
  }

  protected canCopy(value: string | null, resolved: string): boolean {
    return !!value && resolved === value;
  }

  protected async copy(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.copied.set(value);
    } catch {
      this.copied.set(null);
    }
  }

  protected search(): void {
    if (this.userIdInvalid() || this.rangeInvalid()) return;
    this.page.set(0);
    void this.load();
  }

  protected clear(): void {
    this.type.set(null);
    this.userId.set('');
    this.applicationId.set('');
    this.from.set('');
    this.to.set('');
    this.page.set(0);
    void this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    void this.load();
  }

  protected async load(): Promise<void> {
    const id = ++this.#sequence;
    this.loading.set(true);
    this.error.set(null);
    this.selected.set(null);
    try {
      const result = await this.#api.search({
        type: this.type(),
        userId: this.userId().trim(),
        applicationId: this.applicationId(),
        from: this.from() ? new Date(this.from()).toISOString() : '',
        to: this.to() ? new Date(this.to()).toISOString() : '',
        page: this.page(),
      });
      if (id !== this.#sequence) return;
      this.result.set(result);
      void this.resolveEmails(result.content.flatMap((e) => [e.actorUserId, e.targetUserId]));
    } catch (e) {
      if (id === this.#sequence) this.error.set(messageFor(toApiError(e)));
    } finally {
      if (id === this.#sequence) this.loading.set(false);
    }
  }

  /** Un `AUDITOR` no tiene `users:read` (AUTZ-05): se quedan los identificadores. */
  async resolveEmails(ids: readonly (string | null)[]): Promise<void> {
    if (!this.canReadUsers) return;
    const missing = [...new Set(ids.filter((i): i is string => !!i))].filter((i) => !(i in this.emails()));
    const results = await Promise.allSettled(missing.map((i) => this.#users.get(i)));
    const found: Record<string, string> = {};
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') found[missing[i]] = r.value.email;
    });
    this.emails.update((current) => ({ ...current, ...found }));
  }

  protected select(event: AuditEvent): void {
    this.selected.set(this.selected()?.id === event.id ? null : event);
  }
}
