import { Component, computed, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { ApiError, toApiError } from '../../core/api/problem';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { SecretDialog } from '../../shared/secret-dialog';
import { Application, ApplicationsApi, Client, CreateClientBody, UpdateClientBody } from './applications-api';
import {
  ACCESS_TTL,
  MAX_ORIGINS,
  Platform,
  REFRESH_TTL,
  RefreshDelivery,
  clientIdValidator,
  defaultDelivery,
  defaultRefreshTtl,
  formatDuration,
  originsValidator,
  parseOrigins,
  rangeValidator,
} from './application-rules';

type Field = 'clientId' | 'name' | 'allowedOrigins' | 'accessTokenTtlSeconds' | 'refreshTokenTtlSeconds';

/** Crear (`/clientes/nuevo`) y editar (`/clientes/:clientId`) un cliente de una aplicación (RF-33). */
@Component({
  selector: 'app-client-form',
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialog, SecretDialog],
  templateUrl: './client-form.html',
  styleUrl: './client-form.scss',
})
export class ClientForm implements OnInit {
  readonly #api = inject(ApplicationsApi);
  readonly #router = inject(Router);
  private readonly confirm = viewChild.required<ConfirmDialog>('confirm');
  private readonly secretDialog = viewChild.required<SecretDialog>('secret');

  /** Parámetros de ruta. `clientId` es el UUID interno y no existe al crear. */
  readonly appId = input.required<string>();
  readonly clientId = input<string>();

  protected readonly accessTtl = ACCESS_TTL;
  protected readonly refreshTtl = REFRESH_TTL;
  protected readonly maxOrigins = MAX_ORIGINS;
  protected readonly formatDuration = formatDuration;
  protected readonly editing = computed(() => this.clientId() !== undefined);

  protected readonly app = signal<Application | null>(null);
  protected readonly client = signal<Client | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<ApiError | null>(null);
  protected readonly loadMessage = computed(() => {
    const error = this.loadError();
    return error ? messageFor(error) : null;
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    clientId: ['', [clientIdValidator()]],
    platform: ['WEB' as Platform],
    refreshDelivery: ['COOKIE' as RefreshDelivery],
    allowedOrigins: ['', [originsValidator()]],
    accessTokenTtlSeconds: new FormControl<number | null>(null, [rangeValidator(ACCESS_TTL.min, ACCESS_TTL.max)]),
    refreshTokenTtlSeconds: new FormControl<number | null>(null, [rangeValidator(REFRESH_TTL.min, REFRESH_TTL.max)]),
    status: ['ACTIVE'],
  });
  protected readonly platform = toSignal(this.form.controls.platform.valueChanges, { initialValue: 'WEB' as Platform });
  protected readonly accessValue = toSignal(this.form.controls.accessTokenTtlSeconds.valueChanges, { initialValue: null });
  protected readonly refreshValue = toSignal(this.form.controls.refreshTokenTtlSeconds.valueChanges, { initialValue: null });

  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly serverErrors = signal<Readonly<Record<string, string>>>({});

  ngOnInit(): void {
    // Al elegir la plataforma se propone la entrega que le corresponde, salvo que ya se haya tocado a mano.
    this.form.controls.platform.valueChanges.subscribe((platform) => {
      if (!this.editing() && !this.form.controls.refreshDelivery.dirty) {
        this.form.controls.refreshDelivery.setValue(defaultDelivery(platform));
      }
    });
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.app.set(await this.#api.get(this.appId()));
      const id = this.clientId();
      if (id !== undefined) {
        // No existe un GET de un solo cliente (L6): se busca en la lista.
        const client = (await this.#api.listClients(this.appId())).find((c) => c.id === id);
        if (!client) throw new ApiError(404, { code: 'CLIENT_NOT_FOUND', status: 404, title: 'Not found', timestamp: '' });
        this.client.set(client);
        this.form.reset({
          name: client.name,
          clientId: client.clientId,
          platform: client.platform,
          refreshDelivery: client.refreshDelivery,
          allowedOrigins: client.allowedOrigins.join('\n'),
          accessTokenTtlSeconds: client.accessTokenTtlSeconds,
          refreshTokenTtlSeconds: client.refreshTokenTtlSeconds,
          status: client.status,
        });
        // La plataforma y el identificador no se pueden cambiar tras crear el cliente.
        this.form.controls.platform.disable();
        this.form.controls.clientId.disable();
      }
    } catch (e) {
      this.loadError.set(toApiError(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected invalid(name: Field): boolean {
    const control = this.form.controls[name];
    return (control.touched && control.invalid) || !!this.serverErrors()[name];
  }

  protected invalidOrigins(): readonly string[] {
    return parseOrigins(this.form.controls.allowedOrigins.value).invalid;
  }

  protected async submit(): Promise<void> {
    this.formError.set(null);
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    await (this.editing() ? this.#update() : this.#create());
  }

  async #create(): Promise<void> {
    const v = this.form.getRawValue();
    const origins = v.platform === 'WEB' ? parseOrigins(v.allowedOrigins).origins : [];
    const body: CreateClientBody = {
      name: v.name.trim(),
      platform: v.platform,
      refreshDelivery: v.refreshDelivery,
      ...(v.clientId.trim() && { clientId: v.clientId.trim() }),
      ...(origins.length > 0 && { allowedOrigins: origins }),
      ...(v.accessTokenTtlSeconds !== null && { accessTokenTtlSeconds: v.accessTokenTtlSeconds }),
      ...(v.refreshTokenTtlSeconds !== null && { refreshTokenTtlSeconds: v.refreshTokenTtlSeconds }),
    };
    this.submitting.set(true);
    try {
      const created = await this.#api.createClient(this.appId(), body);
      // El secreto de un cliente SERVICE se muestra una sola vez (RF-34).
      if (created.clientSecret) await this.secretDialog().show(created.clientSecret);
      await this.#router.navigate(['/aplicaciones', this.appId()]);
    } catch (e) {
      this.#showError(toApiError(e));
    } finally {
      this.submitting.set(false);
    }
  }

  async #update(): Promise<void> {
    const client = this.client();
    if (!client) return;
    const v = this.form.getRawValue();
    const patch: UpdateClientBody = {};
    if (v.name.trim() !== client.name) patch.name = v.name.trim();
    if (v.refreshDelivery !== client.refreshDelivery) patch.refreshDelivery = v.refreshDelivery;
    if (v.platform === 'WEB') {
      const origins = parseOrigins(v.allowedOrigins).origins;
      if (origins.join('\n') !== client.allowedOrigins.join('\n')) patch.allowedOrigins = origins;
    }
    if (v.accessTokenTtlSeconds !== null && v.accessTokenTtlSeconds !== client.accessTokenTtlSeconds) {
      patch.accessTokenTtlSeconds = v.accessTokenTtlSeconds;
    }
    if (v.refreshTokenTtlSeconds !== null && v.refreshTokenTtlSeconds !== client.refreshTokenTtlSeconds) {
      patch.refreshTokenTtlSeconds = v.refreshTokenTtlSeconds;
    }
    if (v.status !== client.status) patch.status = v.status as Client['status'];

    if (Object.keys(patch).length === 0) {
      this.formError.set('No hay cambios que guardar.');
      return;
    }
    const warnings: string[] = [];
    if (patch.refreshDelivery) {
      warnings.push('Cambiar la entrega del refresh token invalida las sesiones actuales de este cliente.');
    }
    if (patch.status === 'INACTIVE') {
      warnings.push('Un cliente inactivo deja de poder iniciar sesión.');
    }
    if (warnings.length > 0) {
      const confirmed = await this.confirm().open({
        title: `Guardar cambios en ${client.name}`,
        message: warnings.join(' '),
        confirmLabel: 'Guardar',
      });
      if (!confirmed) return;
    }
    this.submitting.set(true);
    try {
      await this.#api.updateClient(this.appId(), client.id, patch);
      await this.#router.navigate(['/aplicaciones', this.appId()]);
    } catch (e) {
      this.#showError(toApiError(e));
    } finally {
      this.submitting.set(false);
    }
  }

  #showError(error: ApiError): void {
    switch (error.code) {
      case 'CLIENT_ID_ALREADY_EXISTS':
        this.serverErrors.set({ clientId: messageFor(error) });
        break;
      case 'VALIDATION_ERROR':
        this.serverErrors.set(
          Object.fromEntries(error.fieldErrors.map((f) => [f.field.replace(/\[\d+]$/, ''), 'El valor no es válido.'])),
        );
        this.formError.set(messageFor(error));
        break;
      default:
        this.formError.set(messageFor(error));
    }
  }

  protected defaultRefreshTtl(): number {
    return defaultRefreshTtl(this.platform());
  }
}
