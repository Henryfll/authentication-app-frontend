import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { userStatusLabel } from '../../shared/labels';
import { Pager } from '../../shared/pager';
import { USER_STATUSES, User, UserFilters, UserPage, UserStatus, UsersApi } from './users-api';

function parseStatus(value: string | null): UserStatus | null {
  return USER_STATUSES.find((s) => s === value) ?? null;
}

@Component({
  selector: 'app-user-list',
  imports: [ReactiveFormsModule, DatePipe, RouterLink, Pager],
  templateUrl: './user-list.html',
})
export class UserList {
  readonly #api = inject(UsersApi);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #params = toSignal(this.#route.queryParamMap, { requireSync: true });
  /** Respuestas que llegan tarde (filtros cambiados mientras cargaba) se descartan. */
  #sequence = 0;

  protected readonly statuses = USER_STATUSES;
  protected readonly statusLabel = userStatusLabel;
  protected readonly canCreate = inject(AuthService).hasPermission('users:write');

  /** El estado de la lista vive en la URL: se puede recargar, compartir y volver atrás. */
  protected readonly filters = computed<UserFilters>(() => {
    const params = this.#params();
    return {
      email: params.get('email') ?? '',
      status: parseStatus(params.get('status')),
      page: Math.max(0, Number(params.get('page')) || 0),
    };
  });
  protected readonly form = inject(NonNullableFormBuilder).group({ email: [''], status: [''] });

  protected readonly users = signal<UserPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  /** Correo del usuario recién creado, recibido al volver de «Crear usuario». */
  protected readonly created = signal<string | null>(
    (this.#router.currentNavigation()?.extras.state?.['created'] as string | undefined) ?? null,
  );

  constructor() {
    effect(() => {
      const filters = this.filters();
      untracked(() => {
        this.form.setValue({ email: filters.email, status: filters.status ?? '' });
        void this.#load(filters);
      });
    });
  }

  protected fullName(user: User): string {
    return [user.firstName, user.lastName].filter(Boolean).join(' ') || '—';
  }

  protected search(): void {
    const { email, status } = this.form.getRawValue();
    void this.#navigate({ email: email.trim() || null, status: status || null, page: null });
  }

  protected clear(): void {
    void this.#navigate({ email: null, status: null, page: null });
  }

  protected goTo(page: number): void {
    void this.#navigate({ page: page || null });
  }

  protected reload(): void {
    void this.#load(this.filters());
  }

  #navigate(queryParams: Record<string, string | number | null>): Promise<boolean> {
    return this.#router.navigate([], { relativeTo: this.#route, queryParams, queryParamsHandling: 'merge' });
  }

  async #load(filters: UserFilters): Promise<void> {
    const id = ++this.#sequence;
    this.loading.set(true);
    this.error.set(null);
    try {
      const page = await this.#api.list(filters);
      if (id === this.#sequence) this.users.set(page);
    } catch (e) {
      if (id === this.#sequence) this.error.set(messageFor(toApiError(e)));
    } finally {
      if (id === this.#sequence) this.loading.set(false);
    }
  }
}
