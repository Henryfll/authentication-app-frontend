import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { ApiError, toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { accessStatusLabel } from '../../shared/labels';
import { Application, ApplicationsApi } from '../applications/applications-api';
import { isPlatformApp } from '../applications/application-rules';
import { Role, RolesApi } from '../roles/roles-api';
import { User, UsersApi } from '../users/users-api';
import { Access, ACCESS_STATUSES, AccessApi, AccessPage, AccessStatus } from './access-api';

type Message = { kind: 'ok' | 'error'; text: string } | null;
interface Target {
  readonly userId: string;
  readonly isNew: boolean;
}

/** `Date` ISO → valor de `<input type="datetime-local">` en hora local. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Accesos de una aplicación (RF-40 a RF-42) y, para `auth-admin`, la vista de administradores de la plataforma
 * (RF-43) con confirmación reforzada (L19).
 */
@Component({
  selector: 'app-app-access',
  imports: [RouterLink, DatePipe, ConfirmDialog],
  templateUrl: './app-access.html',
  styleUrl: './app-access.scss',
})
export class AppAccess implements OnInit {
  readonly #apps = inject(ApplicationsApi);
  readonly #api = inject(AccessApi);
  readonly #rolesApi = inject(RolesApi);
  readonly #usersApi = inject(UsersApi);
  readonly #auth = inject(AuthService);
  private readonly confirm = viewChild.required<ConfirmDialog>('confirm');

  /** Parámetro de ruta `:appId`. */
  readonly appId = input.required<string>();
  /** Parámetro de consulta `?usuario=<id>`: abre el editor para ese usuario (desde su ficha). */
  readonly usuario = input<string>();

  protected readonly canWrite = this.#auth.hasPermission('access:write');
  protected readonly canReadUsers = this.#auth.hasPermission('users:read');
  protected readonly statuses = ACCESS_STATUSES;
  protected readonly statusLabel = accessStatusLabel;
  protected readonly grantStatuses: readonly AccessStatus[] = ['ACTIVE', 'SUSPENDED'];

  protected readonly app = signal<Application | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<ApiError | null>(null);
  protected readonly loadMessage = computed(() => {
    const error = this.loadError();
    return error ? messageFor(error) : null;
  });
  protected readonly isPlatform = computed(() => {
    const app = this.app();
    return app !== null && isPlatformApp(app);
  });

  protected readonly filter = signal<AccessStatus | null>(null);
  protected readonly page = signal(0);
  protected readonly accesses = signal<AccessPage | null>(null);
  protected readonly listLoading = signal(false);
  protected readonly listError = signal<string | null>(null);
  protected readonly emails = signal<Readonly<Record<string, string>>>({});
  protected readonly message = signal<Message>(null);

  protected readonly roles = signal<readonly Role[]>([]);
  protected readonly rolesError = signal<string | null>(null);

  // --- Editor (conceder / editar) ---
  protected readonly target = signal<Target | null>(null);
  protected readonly search = signal('');
  protected readonly candidates = signal<readonly User[] | null>(null);
  protected readonly searchError = signal<string | null>(null);
  protected readonly status = signal<AccessStatus>('ACTIVE');
  protected readonly selectedRoles = signal<ReadonlySet<string>>(new Set());
  protected readonly validFrom = signal('');
  protected readonly validUntil = signal('');
  protected readonly saving = signal(false);
  protected readonly editorError = signal<string | null>(null);
  protected readonly datesInvalid = computed(() => {
    const from = this.validFrom();
    const until = this.validUntil();
    return !!from && !!until && new Date(until) <= new Date(from);
  });
  protected readonly targetIsSelf = computed(() => this.isSelf(this.target()?.userId));
  protected readonly offeredStatuses = computed(() =>
    this.isPlatform() && this.targetIsSelf() ? (['ACTIVE'] as const) : this.grantStatuses,
  );

  ngOnInit(): void {
    void this.load();
  }

  protected isSelf(userId: string | undefined): boolean {
    return !!userId && this.#auth.claims()?.sub === userId;
  }

  protected who(userId: string): string {
    return this.emails()[userId] ?? userId;
  }

  protected roleCodes(access: Access): string {
    return access.roles.map((r) => r.code).join(', ');
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.app.set(await this.#apps.get(this.appId()));
      void this.loadList();
      void this.loadRoles();
      void this.openForUser();
    } catch (e) {
      this.loadError.set(toApiError(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** Desde la ficha del usuario: edita su acceso si ya tiene uno y, si no, lo concede. */
  protected async openForUser(): Promise<void> {
    const userId = this.usuario();
    if (!userId || !this.canWrite) return;
    void this.resolveEmails([userId]);
    try {
      this.startEdit(await this.#api.get(this.appId(), userId));
    } catch (e) {
      if (toApiError(e).status !== 404) {
        this.message.set({ kind: 'error', text: messageFor(toApiError(e)) });
        return;
      }
      this.startNew();
      this.target.set({ userId, isNew: true });
    }
  }

  protected async loadRoles(): Promise<void> {
    this.rolesError.set(null);
    try {
      this.roles.set(await this.#rolesApi.list(this.appId()));
    } catch (e) {
      this.rolesError.set(messageFor(toApiError(e)));
    }
  }

  protected async loadList(): Promise<void> {
    this.listLoading.set(true);
    this.listError.set(null);
    try {
      const page = await this.#api.listForApplication(this.appId(), this.filter(), this.page());
      this.accesses.set(page);
      void this.resolveEmails(page.content.map((a) => a.userId));
    } catch (e) {
      this.listError.set(messageFor(toApiError(e)));
    } finally {
      this.listLoading.set(false);
    }
  }

  /** La lista solo trae el id del usuario; con `users:read` se resuelve el correo. */
  async resolveEmails(ids: readonly string[]): Promise<void> {
    if (!this.canReadUsers) return;
    const missing = [...new Set(ids)].filter((id) => !(id in this.emails()));
    const results = await Promise.allSettled(missing.map((id) => this.#usersApi.get(id)));
    const found: Record<string, string> = {};
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') found[missing[i]] = r.value.email;
    });
    this.emails.update((current) => ({ ...current, ...found }));
  }

  protected setFilter(value: string): void {
    this.filter.set((value || null) as AccessStatus | null);
    this.page.set(0);
    void this.loadList();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    void this.loadList();
  }

  // --- Editor ---
  protected startNew(): void {
    this.message.set(null);
    this.editorError.set(null);
    this.target.set({ userId: '', isNew: true });
    this.search.set('');
    this.candidates.set(null);
    this.status.set('ACTIVE');
    this.selectedRoles.set(new Set());
    this.validFrom.set('');
    this.validUntil.set('');
  }

  protected startEdit(access: Access): void {
    this.message.set(null);
    this.editorError.set(null);
    this.target.set({ userId: access.userId, isNew: false });
    this.status.set(access.status === 'SUSPENDED' && !(this.isPlatform() && this.isSelf(access.userId)) ? 'SUSPENDED' : 'ACTIVE');
    this.selectedRoles.set(new Set(access.roles.map((r) => r.id)));
    this.validFrom.set(toLocalInput(access.validFrom));
    this.validUntil.set(toLocalInput(access.validUntil));
  }

  protected cancelEdit(): void {
    this.target.set(null);
  }

  protected async searchUsers(): Promise<void> {
    this.searchError.set(null);
    try {
      const page = await this.#usersApi.list({ email: this.search().trim(), status: null, page: 0 });
      this.candidates.set(page.content);
      this.emails.update((c) => ({ ...c, ...Object.fromEntries(page.content.map((u) => [u.id, u.email])) }));
    } catch (e) {
      this.searchError.set(messageFor(toApiError(e)));
    }
  }

  protected pick(user: User): void {
    this.target.set({ userId: user.id, isNew: true });
    this.candidates.set(null);
  }

  protected toggleRole(id: string, checked: boolean): void {
    this.selectedRoles.update((set) => {
      const next = new Set(set);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  /** Suspender o revocar cierra las sesiones del usuario en esta aplicación; en `auth-admin`, se refuerza. */
  async #confirmRestriction(userId: string, verb: 'Suspender' | 'Revocar'): Promise<boolean> {
    const app = this.app();
    const platform = this.isPlatform();
    const who = this.who(userId);
    return this.confirm().open({
      title: `${verb} el acceso de ${who}`,
      message: platform
        ? `${verb} este acceso cierra sus sesiones en la consola y le impide volver a entrar. El backend no impide dejar la plataforma sin administradores: si es el último SUPER_ADMIN, nadie podrá gestionarla.`
        : `${verb} este acceso cierra las sesiones del usuario en ${app?.name ?? 'la aplicación'}.`,
      confirmLabel: verb,
      ...(platform && { requireText: who }),
    });
  }

  protected async save(): Promise<void> {
    const target = this.target();
    if (!target || !target.userId) return;
    this.editorError.set(null);
    if (this.datesInvalid()) return;
    if (this.status() === 'SUSPENDED' && !(await this.#confirmRestriction(target.userId, 'Suspender'))) return;
    const body = {
      roleIds: [...this.selectedRoles()],
      status: this.status(),
      ...(this.validFrom() && { validFrom: new Date(this.validFrom()).toISOString() }),
      ...(this.validUntil() && { validUntil: new Date(this.validUntil()).toISOString() }),
    };
    this.saving.set(true);
    try {
      const { created } = await this.#api.grant(this.appId(), target.userId, body);
      this.message.set({
        kind: 'ok',
        text: created ? `Acceso concedido a ${this.who(target.userId)}.` : `Acceso de ${this.who(target.userId)} actualizado.`,
      });
      this.target.set(null);
      await this.loadList();
    } catch (e) {
      this.editorError.set(messageFor(toApiError(e)));
    } finally {
      this.saving.set(false);
    }
  }

  protected async revoke(access: Access): Promise<void> {
    this.message.set(null);
    if (!(await this.#confirmRestriction(access.userId, 'Revocar'))) return;
    try {
      await this.#api.revoke(this.appId(), access.userId);
      this.message.set({ kind: 'ok', text: `Acceso de ${this.who(access.userId)} revocado. Se puede volver a conceder.` });
      await this.loadList();
    } catch (e) {
      this.message.set({ kind: 'error', text: messageFor(toApiError(e)) });
    }
  }
}
