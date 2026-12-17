import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { messageFor, sessionEndedMessage } from '../../core/api/error-messages';
import { toApiError } from '../../core/api/problem';
import { AuthService } from '../../core/auth/auth.service';

/**
 * Solo rutas internas: evita redirecciones abiertas a otros sitios. Se rechaza también la barra invertida,
 * que algunos navegadores tratan como `/` (`/\\sitio.com` equivaldría a `//sitio.com`).
 */
export function safeReturnUrl(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.startsWith('/login') && !value.includes('\\')
    ? value
    : '/';
}

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  readonly #auth = inject(AuthService);
  readonly #router = inject(Router);
  readonly #route = inject(ActivatedRoute);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Segundos de espera tras un `429` (RF-01). */
  protected readonly waitSeconds = signal(0);
  protected readonly blocked = computed(() => this.waitSeconds() > 0);
  protected readonly endedMessage = computed(() => {
    const code = this.#auth.endedBy();
    return code === null ? null : sessionEndedMessage(code);
  });

  #countdown: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearInterval(this.#countdown));
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.submitting() || this.blocked()) {
      this.form.markAllAsTouched();
      return;
    }
    this.submitting.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await this.#auth.login(email.trim(), password);
      await this.#router.navigateByUrl(safeReturnUrl(this.#route.snapshot.queryParamMap.get('returnUrl')));
    } catch (e) {
      const error = toApiError(e);
      this.error.set(messageFor(error));
      if (error.code === 'TOO_MANY_REQUESTS' && error.retryAfterSeconds) {
        this.#startCountdown(error.retryAfterSeconds);
      }
    } finally {
      this.submitting.set(false);
    }
  }

  #startCountdown(seconds: number): void {
    clearInterval(this.#countdown);
    this.waitSeconds.set(seconds);
    this.#countdown = setInterval(() => {
      this.waitSeconds.update((s) => s - 1);
      if (this.waitSeconds() <= 0) {
        clearInterval(this.#countdown);
        this.error.set(null);
      }
    }, 1000);
  }
}
