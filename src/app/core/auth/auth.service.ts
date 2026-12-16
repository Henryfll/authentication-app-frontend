import { HttpClient } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { components } from '../../../api/schema';
import { toApiError } from '../api/problem';
import { AppConfigService } from '../config/app-config';
import { AccessClaims, decodeAccessToken } from './access-token';
import { deviceName } from './device-name';

type TokenResponse = components['schemas']['TokenResponse'];

export interface Session {
  readonly accessToken: string;
  readonly claims: AccessClaims;
  readonly application: string;
  readonly sessionId: string;
}

/** Errores del refresh tras los que la sesión ya no se puede recuperar (AUTH-07). */
const TERMINAL_REFRESH_CODES: ReadonlySet<string> = new Set([
  'INVALID_REFRESH_TOKEN',
  'REFRESH_TOKEN_REUSED',
  'AUTH_ACCOUNT_INACTIVE',
  'ACCESS_NOT_GRANTED',
  'AUTH_INVALID_CLIENT',
]);

const REFRESH_MARGIN_MS = 60_000;
const MIN_REFRESH_DELAY_MS = 5_000;
const MAX_RETRY_DELAY_MS = 60_000;
const LOCK_NAME = 'auth-refresh';
const CHANNEL_NAME = 'auth-sync';

/** Mensaje entre pestañas: termina las sesiones que coincidan (AUTH-09). */
interface SyncMessage {
  readonly sessionId?: string;
  readonly userId?: string;
}

/**
 * Sesión del administrador. El access token vive solo en memoria (AUTH-02).
 *
 * El refresh token se gestiona según lo que devuelva el backend: con `refreshDelivery=COOKIE` nunca
 * lo vemos (cookie HttpOnly); con `BODY` llega en el cuerpo, se guarda solo en memoria y se
 * sustituye en cada refresh (AUTH-03). En modo `BODY` la sesión no sobrevive a una recarga.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);
  readonly #session = signal<Session | null>(null);
  readonly #endedBy = signal<string | null>(null);
  readonly #channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

  #refreshToken: string | undefined;
  #inflight: Promise<void> | undefined;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #retries = 0;

  readonly session = this.#session.asReadonly();
  readonly isAuthenticated = computed(() => this.#session() !== null);
  readonly claims = computed(() => this.#session()?.claims ?? null);
  readonly permissions = computed<ReadonlySet<string>>(() => new Set(this.claims()?.permissions ?? []));
  /** Código por el que la sesión terminó sin que el usuario lo pidiera; `null` si no ha pasado. */
  readonly endedBy = this.#endedBy.asReadonly();

  constructor() {
    this.#channel?.addEventListener('message', (event: MessageEvent<SyncMessage>) => {
      const current = this.#session();
      const { sessionId, userId } = event.data;
      if (current && (current.sessionId === sessionId || current.claims.sub === userId)) {
        this.#clear();
        this.#endedBy.set('SESSION_ENDED_ELSEWHERE');
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.#channel?.close();
      clearTimeout(this.#timer);
    });
  }

  accessToken(): string | null {
    return this.#session()?.accessToken ?? null;
  }

  hasPermission(permission: string): boolean {
    return this.permissions().has(permission);
  }

  hasAnyPermission(permissions: readonly string[]): boolean {
    return permissions.some((p) => this.permissions().has(p));
  }

  async login(email: string, password: string): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.#http.post<TokenResponse>(
          this.#url('/api/v1/auth/login'),
          { email, password, deviceName: deviceName() },
          { headers: this.#clientHeader(), withCredentials: true },
        ),
      );
      this.#apply(response);
    } catch (error) {
      throw toApiError(error);
    }
  }

  /** Restaura la sesión al cargar (AUTH-04). Nunca lanza: sin sesión, la interfaz muestra el login. */
  async restore(): Promise<void> {
    try {
      await this.refresh();
    } catch {
      // Sin sesión que restaurar.
    }
  }

  /**
   * Renueva los tokens. Un solo refresh a la vez: dentro de la pestaña (comparten la misma promesa)
   * y entre pestañas (Web Locks), porque dos refresh con el mismo token cierran la sesión (AUTH-06).
   */
  refresh(): Promise<void> {
    this.#inflight ??= this.#lockedRefresh().finally(() => {
      this.#inflight = undefined;
    });
    return this.#inflight;
  }

  logout(): Promise<void> {
    return this.#serverLogout('/api/v1/auth/logout', false);
  }

  logoutAll(): Promise<void> {
    return this.#serverLogout('/api/v1/auth/logout-all', true);
  }

  async #serverLogout(path: string, all: boolean): Promise<void> {
    const current = this.#session();
    try {
      await firstValueFrom(this.#http.post<void>(this.#url(path), null, { withCredentials: true }));
    } catch {
      // El estado local se borra siempre, aunque la llamada falle (AUTH-08).
    } finally {
      this.#clear();
      if (current) {
        const message: SyncMessage = all ? { userId: current.claims.sub } : { sessionId: current.sessionId };
        this.#channel?.postMessage(message);
      }
    }
  }

  async #lockedRefresh(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && 'locks' in navigator) {
        await navigator.locks.request(LOCK_NAME, () => this.#callRefresh());
      } else {
        await this.#callRefresh();
      }
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code !== null && TERMINAL_REFRESH_CODES.has(apiError.code)) {
        this.#end(apiError.code);
      }
      throw apiError;
    }
  }

  async #callRefresh(): Promise<void> {
    const body = this.#refreshToken ? { refreshToken: this.#refreshToken } : null;
    const response = await firstValueFrom(
      this.#http.post<TokenResponse>(this.#url('/api/v1/auth/refresh'), body, {
        headers: this.#clientHeader(),
        withCredentials: true,
      }),
    );
    this.#apply(response);
  }

  #apply(response: TokenResponse): void {
    const claims = decodeAccessToken(response.accessToken);
    this.#refreshToken = response.refreshToken;
    this.#retries = 0;
    this.#endedBy.set(null);
    this.#session.set({
      accessToken: response.accessToken,
      claims,
      application: response.application,
      sessionId: response.sessionId,
    });
    this.#schedule(response.expiresIn * 1000 - REFRESH_MARGIN_MS);
  }

  /** Renovación proactiva ~60 s antes de caducar (AUTH-05). */
  #schedule(delayMs: number): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.#proactiveRefresh(), Math.max(delayMs, MIN_REFRESH_DELAY_MS));
  }

  async #proactiveRefresh(): Promise<void> {
    try {
      await this.refresh();
    } catch {
      // Un fallo transitorio no cierra la sesión: reintento con espera creciente (AUTH-07).
      if (this.isAuthenticated()) {
        this.#schedule(Math.min(MIN_REFRESH_DELAY_MS * 2 ** this.#retries++, MAX_RETRY_DELAY_MS));
      }
    }
  }

  /** La sesión terminó sin que el usuario lo pidiera. */
  #end(code: string): void {
    const had = this.#session() !== null;
    this.#clear();
    if (had) {
      this.#endedBy.set(code);
    }
  }

  #clear(): void {
    clearTimeout(this.#timer);
    this.#refreshToken = undefined;
    this.#session.set(null);
  }

  #url(path: string): string {
    return `${this.#config.config.apiBaseUrl}${path}`;
  }

  #clientHeader(): Record<string, string> {
    return { 'X-Client-Id': this.#config.config.clientId };
  }
}
