import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { messageFor } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { ApplicationsApi } from './applications-api';
import { appCodeValidator } from './application-rules';

@Component({
  selector: 'app-app-create',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './app-create.html',
  styleUrl: './app-create.scss',
})
export class AppCreate {
  readonly #api = inject(ApplicationsApi);
  readonly #router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    code: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(50), appCodeValidator()]],
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', [Validators.maxLength(1000)]],
  });
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly serverErrors = signal<Readonly<Record<string, string>>>({});

  protected invalid(name: 'code' | 'name' | 'description'): boolean {
    const control = this.form.controls[name];
    return (control.touched && control.invalid) || !!this.serverErrors()[name];
  }

  protected async submit(): Promise<void> {
    this.formError.set(null);
    this.serverErrors.set({});
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { code, name, description } = this.form.getRawValue();
    this.submitting.set(true);
    try {
      const app = await this.#api.create({
        code: code.trim().toLowerCase(),
        name: name.trim(),
        ...(description.trim() && { description: description.trim() }),
      });
      await this.#router.navigate(['/aplicaciones', app.id]);
    } catch (e) {
      const error = toApiError(e);
      if (error.code === 'APPLICATION_CODE_ALREADY_EXISTS') {
        this.serverErrors.set({ code: messageFor(error) });
      } else if (error.code === 'VALIDATION_ERROR') {
        this.serverErrors.set(Object.fromEntries(error.fieldErrors.map((f) => [f.field, 'El valor no es válido.'])));
        this.formError.set(messageFor(error));
      } else {
        this.formError.set(messageFor(error));
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
