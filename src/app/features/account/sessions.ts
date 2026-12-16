import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { platformLabel } from '../../shared/labels';
import { AccountApi, SessionInfo } from './account-api';

@Component({
  selector: 'app-sessions',
  imports: [DatePipe, ConfirmDialog],
  templateUrl: './sessions.html',
  styleUrl: './sessions.scss',
})
export class Sessions implements OnInit {
  readonly #api = inject(AccountApi);
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  private readonly confirmAll = viewChild.required<ConfirmDialog>('confirmAll');

  protected readonly platformLabel = platformLabel;
  protected readonly sessions = signal<readonly SessionInfo[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.sessions.set(await this.#api.sessions());
    } catch (e) {
      this.error.set(messageFor(toApiError(e)));
    } finally {
      this.loading.set(false);
    }
  }

  protected async revoke(session: SessionInfo): Promise<void> {
    this.actionError.set(null);
    this.busyId.set(session.id);
    try {
      await this.#api.revokeSession(session.id);
    } catch (e) {
      const error = toApiError(e);
      // Si ya no existe (otro dispositivo la cerró), basta con refrescar la lista.
      if (error.code !== 'SESSION_NOT_FOUND') this.actionError.set(messageFor(error));
    } finally {
      this.busyId.set(null);
    }
    await this.load();
  }

  protected async closeAll(): Promise<void> {
    if (!(await this.confirmAll().open())) return;
    await this.#auth.logoutAll();
    await this.#router.navigateByUrl('/login');
  }
}
