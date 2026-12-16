import { Component, computed, inject, input, OnInit, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { ApiError, toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { Application, ApplicationsApi } from '../applications/applications-api';
import { Permission, PermissionsApi } from './permissions-api';
import { isPermissionCode, PERMISSION_CODE_MAX, ROLE_CODE_PATTERN } from './role-rules';
import { Role, RolesApi } from './roles-api';

type Message = { kind: 'ok' | 'error'; text: string } | null;

/** Permisos y roles de una aplicación (RF-35, RF-36). */
@Component({
  selector: 'app-app-roles',
  imports: [ReactiveFormsModule, RouterLink, ConfirmDialog],
  templateUrl: './app-roles.html',
  styleUrl: './app-roles.scss',
})
export class AppRoles implements OnInit {
  readonly #apps = inject(ApplicationsApi);
  readonly #permissionsApi = inject(PermissionsApi);
  readonly #rolesApi = inject(RolesApi);
  private readonly confirm = viewChild.required<ConfirmDialog>('confirm');

  /** Parámetro de ruta `:appId`. */
  readonly appId = input.required<string>();

  protected readonly canWrite = inject(AuthService).hasPermission('applications:write');
  protected readonly permissionMax = PERMISSION_CODE_MAX;

  protected readonly app = signal<Application | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<ApiError | null>(null);
  protected readonly loadMessage = computed(() => {
    const error = this.loadError();
    return error ? messageFor(error) : null;
  });

  protected readonly permissions = signal<readonly Permission[] | null>(null);
  protected readonly permissionsError = signal<string | null>(null);
  protected readonly roles = signal<readonly Role[] | null>(null);
  protected readonly rolesError = signal<string | null>(null);

  // --- Alta de permiso ---
  protected readonly permissionForm = inject(NonNullableFormBuilder).group({
    code: ['', [Validators.required, (c: { value: string }) => (isPermissionCode(c.value.trim()) ? null : { pattern: true })]],
    description: ['', [Validators.maxLength(1000)]],
  });
  protected readonly creatingPermission = signal(false);
  protected readonly permissionMessage = signal<Message>(null);
  protected readonly permissionCodeError = signal<string | null>(null);

  // --- Alta de rol ---
  protected readonly roleForm = inject(NonNullableFormBuilder).group({
    code: ['', [Validators.required, Validators.pattern(ROLE_CODE_PATTERN)]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(1000)]],
  });
  protected readonly newRolePermissions = signal<ReadonlySet<string>>(new Set());
  protected readonly creatingRole = signal(false);
  protected readonly roleMessage = signal<Message>(null);
  protected readonly roleCodeError = signal<string | null>(null);

  // --- Edición de los permisos de un rol ---
  protected readonly editingId = signal<string | null>(null);
  protected readonly draft = signal<ReadonlySet<string>>(new Set());
  protected readonly savingPermissions = signal(false);
  protected readonly editMessage = signal<Message>(null);
  protected readonly editing = computed(() => this.roles()?.find((r) => r.id === this.editingId()) ?? null);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.app.set(await this.#apps.get(this.appId()));
      void this.loadPermissions();
      void this.loadRoles();
    } catch (e) {
      this.loadError.set(toApiError(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected async loadPermissions(): Promise<void> {
    this.permissionsError.set(null);
    try {
      this.permissions.set(await this.#permissionsApi.list(this.appId()));
    } catch (e) {
      this.permissionsError.set(messageFor(toApiError(e)));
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

  protected permissionInvalid(): boolean {
    const control = this.permissionForm.controls.code;
    return (control.touched && control.invalid) || !!this.permissionCodeError();
  }

  protected async createPermission(): Promise<void> {
    this.permissionMessage.set(null);
    this.permissionCodeError.set(null);
    if (this.permissionForm.invalid) {
      this.permissionForm.markAllAsTouched();
      return;
    }
    const { code, description } = this.permissionForm.getRawValue();
    this.creatingPermission.set(true);
    try {
      const created = await this.#permissionsApi.create(this.appId(), {
        code: code.trim(),
        ...(description.trim() && { description: description.trim() }),
      });
      this.permissionForm.reset();
      this.permissionMessage.set({ kind: 'ok', text: `Permiso «${created.code}» creado.` });
      await this.loadPermissions();
    } catch (e) {
      const error = toApiError(e);
      if (error.code === 'PERMISSION_ALREADY_EXISTS') this.permissionCodeError.set(messageFor(error));
      else this.permissionMessage.set({ kind: 'error', text: messageFor(error) });
    } finally {
      this.creatingPermission.set(false);
    }
  }

  protected roleInvalid(name: 'code' | 'name' | 'description'): boolean {
    const control = this.roleForm.controls[name];
    return (control.touched && control.invalid) || (name === 'code' && !!this.roleCodeError());
  }

  protected toggleNew(id: string, checked: boolean): void {
    this.newRolePermissions.update((set) => toggled(set, id, checked));
  }

  protected async createRole(): Promise<void> {
    this.roleMessage.set(null);
    this.roleCodeError.set(null);
    if (this.roleForm.invalid) {
      this.roleForm.markAllAsTouched();
      return;
    }
    const { code, name, description } = this.roleForm.getRawValue();
    this.creatingRole.set(true);
    try {
      const created = await this.#rolesApi.create(this.appId(), {
        code: code.trim(),
        name: name.trim(),
        ...(description.trim() && { description: description.trim() }),
        permissionIds: [...this.newRolePermissions()],
      });
      this.roleForm.reset();
      this.newRolePermissions.set(new Set());
      this.roleMessage.set({ kind: 'ok', text: `Rol «${created.code}» creado.` });
      await this.loadRoles();
    } catch (e) {
      const error = toApiError(e);
      if (error.code === 'ROLE_ALREADY_EXISTS') this.roleCodeError.set(messageFor(error));
      else this.roleMessage.set({ kind: 'error', text: messageFor(error) });
    } finally {
      this.creatingRole.set(false);
    }
  }

  protected startEdit(role: Role): void {
    this.editMessage.set(null);
    this.editingId.set(role.id);
    this.draft.set(new Set(role.permissions.map((p) => p.id)));
  }

  protected cancelEdit(): void {
    this.editingId.set(null);
  }

  protected toggleDraft(id: string, checked: boolean): void {
    this.draft.update((set) => toggled(set, id, checked));
  }

  protected async savePermissions(): Promise<void> {
    const role = this.editing();
    if (!role) return;
    const draft = this.draft();
    const removed = role.permissions.filter((p) => !draft.has(p.id));
    if (removed.length > 0) {
      const ok = await this.confirm().open({
        title: 'Quitar permisos del rol',
        message: `Se quitarán ${removed.length === 1 ? 'el permiso' : `${removed.length} permisos`} (${removed.map((p) => p.code).join(', ')}) al rol ${role.code}. Los usuarios con este rol los perderán al renovar su sesión.`,
        confirmLabel: 'Guardar cambios',
      });
      if (!ok) return;
    }
    this.editMessage.set(null);
    this.savingPermissions.set(true);
    try {
      const updated = await this.#rolesApi.replacePermissions(this.appId(), role.id, [...draft]);
      this.roles.update((list) => list?.map((r) => (r.id === updated.id ? updated : r)) ?? null);
      this.editingId.set(null);
      this.roleMessage.set({ kind: 'ok', text: `Permisos del rol «${updated.code}» actualizados.` });
    } catch (e) {
      this.editMessage.set({ kind: 'error', text: messageFor(toApiError(e)) });
    } finally {
      this.savingPermissions.set(false);
    }
  }
}

function toggled(set: ReadonlySet<string>, id: string, checked: boolean): ReadonlySet<string> {
  const next = new Set(set);
  if (checked) next.add(id);
  else next.delete(id);
  return next;
}
