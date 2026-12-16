import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { ApiError, toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { appStatusLabel, clientStatusLabel, deliveryLabel, platformLabel } from '../../shared/labels';
import { SecretDialog } from '../../shared/secret-dialog';
import { Role, RolesApi } from '../roles/roles-api';
import { Application, ApplicationsApi, Client, UpdateApplicationBody } from './applications-api';
import { isPlatformApp } from './application-rules';

type Message = { kind: 'ok' | 'error'; text: string } | null;

@Component({
  selector: 'app-app-detail',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, ConfirmDialog, SecretDialog],
  templateUrl: './app-detail.html',
  styleUrl: './app-detail.scss',
})
export class AppDetail implements OnInit {
  readonly #api = inject(ApplicationsApi);
  readonly #rolesApi = inject(RolesApi);
  private readonly confirm = viewChild.required<ConfirmDialog>('confirm');
  private readonly secretDialog = viewChild.required<SecretDialog>('secret');

  /** Parámetro de ruta `:appId`. */
  readonly appId = input.required<string>();

  protected readonly statusLabel = appStatusLabel;
  protected readonly clientStatusLabel = clientStatusLabel;
  protected readonly deliveryLabel = deliveryLabel;
  protected readonly platformLabel = platformLabel;
  protected readonly canWrite = inject(AuthService).hasPermission('applications:write');
  protected readonly canReadAccess = inject(AuthService).hasPermission('access:read');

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

  protected readonly clients = signal<readonly Client[] | null>(null);
  protected readonly clientsError = signal<string | null>(null);
  protected readonly roles = signal<readonly Role[]>([]);
  protected readonly rolesError = signal<string | null>(null);
  protected readonly clientMessage = signal<Message>(null);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      name: ['', [Validators.required, Validators.maxLength(100)]],
      description: ['', [Validators.maxLength(1000)]],
      status: ['ACTIVE'],
      selfRegistration: [false],
      defaultRoleId: [''],
    },
    {
      validators: [
        // Activar el auto-registro exige un rol por defecto (sección 10).
        (group: AbstractControl): ValidationErrors | null =>
          group.get('selfRegistration')?.value && !group.get('defaultRoleId')?.value ? { roleRequired: true } : null,
        // El backend no permite vaciar un valor con PATCH (sección 7.7).
        (group: AbstractControl): ValidationErrors | null =>
          this.app()?.description && !String(group.get('description')?.value ?? '').trim()
            ? { descriptionCleared: true }
            : null,
      ],
    },
  );
  protected readonly saving = signal(false);
  protected readonly saveMessage = signal<Message>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const app = await this.#api.get(this.appId());
      this.app.set(app);
      this.#fillForm(app);
      void this.loadClients();
      void this.loadRoles();
    } catch (e) {
      this.loadError.set(toApiError(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected async loadClients(): Promise<void> {
    this.clientsError.set(null);
    try {
      this.clients.set(await this.#api.listClients(this.appId()));
    } catch (e) {
      this.clientsError.set(messageFor(toApiError(e)));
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

  #fillForm(app: Application): void {
    this.form.reset({
      name: app.name,
      description: app.description ?? '',
      status: app.status,
      selfRegistration: app.selfRegistration,
      defaultRoleId: app.defaultRoleId ?? '',
    });
  }

  protected showError(name: 'name' | 'description'): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  /** RF-32: solo se envían los campos que cambian (PATCH). */
  protected async save(): Promise<void> {
    const app = this.app();
    this.saveMessage.set(null);
    if (!app) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const patch: UpdateApplicationBody = {};
    if (value.name.trim() !== app.name) patch.name = value.name.trim();
    if (value.description.trim() !== (app.description ?? '')) patch.description = value.description.trim();
    if (value.status !== app.status) patch.status = value.status as Application['status'];
    if (value.selfRegistration !== app.selfRegistration) patch.selfRegistration = value.selfRegistration;
    if (value.defaultRoleId && value.defaultRoleId !== app.defaultRoleId) patch.defaultRoleId = value.defaultRoleId;
    if (Object.keys(patch).length === 0) {
      this.saveMessage.set({ kind: 'ok', text: 'No hay cambios que guardar.' });
      return;
    }
    if (patch.status === 'INACTIVE') {
      const confirmed = await this.confirm().open({
        title: `Desactivar ${app.code}`,
        message: 'Desactivar la aplicación impide iniciar sesión en todos sus clientes.',
        confirmLabel: 'Desactivar',
      });
      if (!confirmed) return;
    }
    this.saving.set(true);
    try {
      const updated = await this.#api.update(app.id, patch);
      this.app.set(updated);
      this.#fillForm(updated);
      this.saveMessage.set({ kind: 'ok', text: 'Cambios guardados.' });
    } catch (e) {
      this.saveMessage.set({ kind: 'error', text: messageFor(toApiError(e)) });
    } finally {
      this.saving.set(false);
    }
  }

  /** RF-34: el secreto anterior deja de valer ya; el nuevo se muestra una sola vez. */
  protected async rotateSecret(client: Client): Promise<void> {
    this.clientMessage.set(null);
    const confirmed = await this.confirm().open({
      title: `Rotar el secreto de ${client.name}`,
      message: 'El secreto anterior deja de valer ya. Los servicios que lo usen dejarán de autenticarse hasta que se actualicen.',
      confirmLabel: 'Rotar secreto',
    });
    if (!confirmed) return;
    try {
      const rotated = await this.#api.rotateSecret(this.appId(), client.id);
      if (!rotated.clientSecret) throw new ApiError(500, null);
      await this.secretDialog().show(rotated.clientSecret);
    } catch (e) {
      this.clientMessage.set({ kind: 'error', text: messageFor(toApiError(e)) });
    }
  }
}
