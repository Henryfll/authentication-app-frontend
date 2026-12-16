import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { PASSWORD_RULES, userStatusLabel } from '../../shared/labels';
import { AccountApi, Me } from './account-api';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { newPassword, confirmPassword } = group.getRawValue() as Record<string, string>;
  return newPassword === confirmPassword ? null : { mismatch: true };
}

function differentFromCurrent(group: AbstractControl): ValidationErrors | null {
  const { currentPassword, newPassword } = group.getRawValue() as Record<string, string>;
  return currentPassword && newPassword && currentPassword === newPassword ? { same: true } : null;
}

@Component({
  selector: 'app-account',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './account.html',
  styleUrl: './account.scss',
})
export class Account implements OnInit {
  readonly #api = inject(AccountApi);

  protected readonly rules = PASSWORD_RULES;
  protected readonly statusLabel = userStatusLabel;

  protected readonly me = signal<Me | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly loading = signal(true);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      currentPassword: ['', [Validators.required, Validators.maxLength(128)]],
      newPassword: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: [passwordsMatch, differentFromCurrent] },
  );
  protected readonly submitting = signal(false);
  protected readonly saved = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** Errores que devuelve el servidor, por campo (ERR-03). */
  protected readonly serverErrors = signal<Readonly<Record<string, string>>>({});

  protected readonly fullName = computed(() => {
    const me = this.me();
    return me ? [me.firstName, me.lastName].filter(Boolean).join(' ') || '—' : '';
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      this.me.set(await this.#api.me());
    } catch (e) {
      this.loadError.set(messageFor(toApiError(e)));
    } finally {
      this.loading.set(false);
    }
  }

  protected showError(name: 'currentPassword' | 'newPassword' | 'confirmPassword'): boolean {
    const control = this.form.controls[name];
    return control.touched && control.invalid;
  }

  protected async submit(): Promise<void> {
    this.saved.set(false);
    this.formError.set(null);
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    const { currentPassword, newPassword } = this.form.getRawValue();
    try {
      await this.#api.changePassword(currentPassword, newPassword);
      this.form.reset();
      this.saved.set(true);
    } catch (e) {
      const error = toApiError(e);
      switch (error.code) {
        case 'INVALID_CURRENT_PASSWORD':
          this.serverErrors.set({ currentPassword: messageFor(error) });
          break;
        case 'PASSWORD_POLICY_VIOLATION':
          this.serverErrors.set({ newPassword: `${messageFor(error)} ${PASSWORD_RULES}` });
          break;
        case 'VALIDATION_ERROR':
          this.serverErrors.set(Object.fromEntries(error.fieldErrors.map((f) => [f.field, 'El valor no es válido.'])));
          this.formError.set(messageFor(error));
          break;
        default:
          this.formError.set(messageFor(error));
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
