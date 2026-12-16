import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { appStatusLabel } from '../../shared/labels';
import { Pager } from '../../shared/pager';
import { Application, ApplicationPage, ApplicationsApi } from './applications-api';
import { isPlatformApp } from './application-rules';

@Component({
  selector: 'app-app-list',
  imports: [DatePipe, RouterLink, Pager],
  templateUrl: './app-list.html',
})
export class AppList {
  readonly #api = inject(ApplicationsApi);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);
  readonly #params = toSignal(this.#route.queryParamMap, { requireSync: true });
  #sequence = 0;

  protected readonly statusLabel = appStatusLabel;
  protected readonly isPlatform = (app: Application): boolean => isPlatformApp(app);
  protected readonly canCreate = inject(AuthService).hasPermission('applications:write');
  protected readonly page = computed(() => Math.max(0, Number(this.#params().get('page')) || 0));

  protected readonly apps = signal<ApplicationPage | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const page = this.page();
      untracked(() => void this.#load(page));
    });
  }

  protected goTo(page: number): void {
    void this.#router.navigate([], {
      relativeTo: this.#route,
      queryParams: { page: page || null },
      queryParamsHandling: 'merge',
    });
  }

  protected reload(): void {
    void this.#load(this.page());
  }

  async #load(page: number): Promise<void> {
    const id = ++this.#sequence;
    this.loading.set(true);
    this.error.set(null);
    try {
      const result = await this.#api.list(page);
      if (id === this.#sequence) this.apps.set(result);
    } catch (e) {
      if (id === this.#sequence) this.error.set(messageFor(toApiError(e)));
    } finally {
      if (id === this.#sequence) this.loading.set(false);
    }
  }
}
