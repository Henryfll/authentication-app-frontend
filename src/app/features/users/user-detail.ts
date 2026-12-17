import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { ApiError, toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { PASSWORD_RULES, accessStatusLabel, statusChangeConsequence, userStatusLabel } from '../../shared/labels';
import { generatePassword } from '../../shared/password';
import { Access, AccessApi } from '../access/access-api';
import { Application, ApplicationsApi } from '../applications/applications-api';
import { USER_STATUSES, User, UserStatus, UsersApi } from './users-api';

@Component({
  selector: 'app-user-detail',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, ConfirmDialog],
  templateUrl: './user-detail.html',
  styleUrl: './user-detail.scss',
})
export class UserDetail implements OnInit {
  readonly #users = inject(UsersApi);
  readonly #accessApi = inject(AccessApi);
  readonly #auth = inject(AuthService);
  readonly #apps = inject(ApplicationsApi);
  private readonly confirm = viewChild.required<ConfirmDialog>('confirm');

  /** Parámetro de ruta `:userId` (withComponentInputBinding). */
  readonly userId = input.required<string>();

  protected readonly rules = PASSWORD_RULES;
  protected readonly statusLabel = userStatusLabel;
  protected readonly accessStatusLabel = accessStatusLabel;
  protected readonly canWrite = this.#auth.hasPermission('users:write');
  protected readonly canReadAccess = this.#auth.hasPermission('access:read');

  protected readonly user = signal<User | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<ApiError | null>(null);
  protected readonly loadMessage = computed(() => {
    const error = this.loadError();
    return error ? messageFor(error) : null;
  });

  /** Conceder o editar accesos se hace en la pantalla de accesos de la aplicación (RF-41). */
  protected readonly canGrant =
    this.#auth.hasPermission('access:write') && this.#auth.hasPermission('applications:read');
  protected readonly applications = signal<readonly Application[]>([]);
  protected readonly grantAppId = signal('');

  protected readonly access = signal<readonly Access[] | null>(null);
  protected readonly accessError = signal<string | null>(null);

  /** Un administrador no puede bloquearse ni deshabilitarse a sí mismo desde aquí. */
  protected readonly isSelf = computed(() => this.#auth.claims()?.sub === this.user()?.id);
  protected readonly statusOptions = computed<readonly UserStatus[]>(() =>
    USER_STATUSES.filter((s) => s !== this.user()?.status && (!this.isSelf() || s === 'ACTIVE')),
  );

  readonly #fb = inject(NonNullableFormBuilder);
  protected readonly statusForm = this.#fb.group({ status: ['' as UserStatus | ''] });
  protected readonly statusBusy = signal(false);
  protected readonly statusMessage = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  protected readonly passwordForm = this.#fb.group({
    newPassword: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
  });
  protected readonly showPassword = signal(false);
  protected readonly passwordBusy = signal(false);
  protected readonly passwordMessage = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);
  protected readonly passwordServerError = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected fullName(user: User): string {
    return [user.firstName, user.lastName].filter(Boolean).join(' ') || '—';
  }

  protected roleCodes(access: Access): string {
    return access.roles.map((r) => r.code).join(', ');
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.user.set(await this.#users.get(this.userId()));
      void this.loadAccess();
    } catch (e) {
      this.loadError.set(toApiError(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected async loadAccess(): Promise<void> {
    if (!this.canReadAccess) return;
    this.accessError.set(null);
    try {
      this.access.set(await this.#accessApi.listForUser(this.userId()));
    } catch (e) {
      this.accessError.set(messageFor(toApiError(e)));
    }
    if (this.canGrant) {
      try {
        // Primera página: suficiente para elegir; el resto se alcanza desde la lista de aplicaciones.
        this.applications.set((await this.#apps.list(0)).content);
      } catch {
        this.applications.set([]);
      }
    }
  }

  /** RF-23: confirma explicando la consecuencia antes de cambiar el estado. */
  protected async changeStatus(): Promise<void> {
    const user = this.user();
    const target = this.statusForm.controls.status.value;
    if (!user || target === '') return;
    const { verb, message } = statusChangeConsequence(target);
    const confirmed = await this.confirm().open({
      title: `${verb} a ${user.email}`,
      message,
      confirmLabel: verb,
    });
    if (!confirmed) return;

    this.statusBusy.set(true);
    this.statusMessage.set(null);
    try {
      this.user.set(await this.#users.changeStatus(user.id, target));
      this.statusForm.reset();
      this.statusMessage.set({ kind: 'ok', text: `Estado cambiado a «${userStatusLabel(target)}».` });
    } catch (e) {
      this.statusMessage.set({ kind: 'error', text: messageFor(toApiError(e)) });
    } finally {
      this.statusBusy.set(false);
    }
  }

  protected generate(): void {
    this.passwordForm.controls.newPassword.setValue(generatePassword());
    this.passwordForm.controls.newPassword.markAsTouched();
    this.showPassword.set(true);
  }

  protected passwordInvalid(): boolean {
    const control = this.passwordForm.controls.newPassword;
    return (control.touched && control.invalid) || this.passwordServerError() !== null;
  }

  /** RF-24: restablece la contraseña tras confirmar que se cierran todas sus sesiones. */
  protected async resetPassword(): Promise<void> {
    const user = this.user();
    this.passwordMessage.set(null);
    this.passwordServerError.set(null);
    if (!user) return;
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const confirmed = await this.confirm().open({
      title: `Restablecer la contraseña de ${user.email}`,
      message: 'Se cerrarán todas sus sesiones y se levantará el bloqueo temporal. Comunícale la nueva contraseña por un canal seguro.',
      confirmLabel: 'Restablecer',
    });
    if (!confirmed) return;

    this.passwordBusy.set(true);
    try {
      await this.#users.resetPassword(user.id, this.passwordForm.controls.newPassword.value);
      // La contraseña se conserva en pantalla para poder comunicarla; desaparece al salir.
      this.passwordMessage.set({ kind: 'ok', text: 'Contraseña restablecida. Se han cerrado todas sus sesiones.' });
    } catch (e) {
      const error = toApiError(e);
      if (error.code === 'PASSWORD_POLICY_VIOLATION') {
        this.passwordServerError.set(`${messageFor(error)} ${PASSWORD_RULES}`);
      } else {
        this.passwordMessage.set({ kind: 'error', text: messageFor(error) });
      }
    } finally {
      this.passwordBusy.set(false);
    }
  }
}
