import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { PASSWORD_RULES } from '../../shared/labels';
import { generatePassword } from '../../shared/password';
import { UsersApi } from './users-api';

@Component({
  selector: 'app-user-create',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './user-create.html',
  styleUrl: './user-create.scss',
})
export class UserCreate {
  readonly #api = inject(UsersApi);
  readonly #router = inject(Router);

  protected readonly rules = PASSWORD_RULES;
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
    firstName: ['', [Validators.maxLength(100)]],
    lastName: ['', [Validators.maxLength(100)]],
  });
  protected readonly showPassword = signal(false);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** Errores del servidor por campo (ERR-03). */
  protected readonly serverErrors = signal<Readonly<Record<string, string>>>({});

  protected invalid(name: 'email' | 'password' | 'firstName' | 'lastName'): boolean {
    const control = this.form.controls[name];
    return (control.touched && control.invalid) || !!this.serverErrors()[name];
  }

  protected generate(): void {
    this.form.controls.password.setValue(generatePassword());
    this.form.controls.password.markAsTouched();
    this.showPassword.set(true); // para poder copiarla y comunicarla por un canal seguro
  }

  protected async submit(): Promise<void> {
    this.formError.set(null);
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, password, firstName, lastName } = this.form.getRawValue();
    this.submitting.set(true);
    try {
      const user = await this.#api.create({
        email: email.trim(),
        password,
        ...(firstName.trim() && { firstName: firstName.trim() }),
        ...(lastName.trim() && { lastName: lastName.trim() }),
      });
      await this.#router.navigate(['/usuarios'], { state: { created: user.email } });
    } catch (e) {
      const error = toApiError(e);
      switch (error.code) {
        case 'USER_EMAIL_ALREADY_EXISTS':
          this.serverErrors.set({ email: messageFor(error) });
          break;
        case 'PASSWORD_POLICY_VIOLATION':
          this.serverErrors.set({ password: `${messageFor(error)} ${PASSWORD_RULES}` });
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
