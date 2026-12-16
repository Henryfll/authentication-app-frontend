import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ApiError } from '../api/problem';
import { AppConfigService } from '../config/app-config';
import { fakeJwt, problem, tokenResponse } from './auth-testing';
import { AuthService } from './auth.service';

const LOGIN = 'http://api/api/v1/auth/login';
const REFRESH = 'http://api/api/v1/auth/refresh';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'auth-admin-web' } } },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  async function loginOk(overrides = {}): Promise<void> {
    const done = auth.login('admin@local.test', 'secreto-largo-123');
    http.expectOne(LOGIN).flush(tokenResponse(overrides));
    await done;
  }

  describe('login', () => {
    it('envía el client id y el nombre del dispositivo, y guarda la sesión', async () => {
      const done = auth.login('admin@local.test', 'secreto-largo-123');
      const req = http.expectOne(LOGIN);
      expect(req.request.headers.get('X-Client-Id')).toBe('auth-admin-web');
      expect(req.request.withCredentials).toBe(true);
      expect(req.request.body).toMatchObject({ email: 'admin@local.test', password: 'secreto-largo-123' });
      expect(typeof req.request.body.deviceName).toBe('string');
      req.flush(tokenResponse());
      await done;

      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.claims()?.email).toBe('admin@local.test');
      expect(auth.hasPermission('users:read')).toBe(true);
      expect(auth.hasPermission('users:write')).toBe(false);
    });

    it('lanza un ApiError con el code del backend', async () => {
      const done = auth.login('a@b.c', 'mal');
      const { status, body } = problem(401, 'AUTH_INVALID_CREDENTIALS');
      http.expectOne(LOGIN).flush(body, { status, statusText: 'Unauthorized' });
      await expect(done).rejects.toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS', status: 401 });
      expect(auth.isAuthenticated()).toBe(false);
    });

    it('distingue un error de red', async () => {
      const done = auth.login('a@b.c', 'x');
      http.expectOne(LOGIN).error(new ProgressEvent('error'));
      const error: unknown = await done.catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).isNetwork).toBe(true);
    });
  });

  describe('refresh', () => {
    it('un solo refresh a la vez: las llamadas simultáneas comparten la petición (AUTH-06)', async () => {
      await loginOk();
      const a = auth.refresh();
      const b = auth.refresh();
      http.expectOne(REFRESH).flush(tokenResponse({}, { email: 'nuevo@local.test' }));
      await Promise.all([a, b]);
      expect(auth.claims()?.email).toBe('nuevo@local.test');
    });

    it('con cookie no envía cuerpo', async () => {
      await loginOk();
      const done = auth.refresh();
      const req = http.expectOne(REFRESH);
      expect(req.request.body).toBeNull();
      expect(req.request.withCredentials).toBe(true);
      expect(req.request.headers.get('X-Client-Id')).toBe('auth-admin-web');
      req.flush(tokenResponse());
      await done;
    });

    it('con refreshDelivery=BODY envía el refresh token y lo sustituye en cada rotación (AUTH-03)', async () => {
      await loginOk({ refreshToken: 'r1' });

      let done = auth.refresh();
      let req = http.expectOne(REFRESH);
      expect(req.request.body).toEqual({ refreshToken: 'r1' });
      req.flush(tokenResponse({ refreshToken: 'r2' }));
      await done;

      done = auth.refresh();
      req = http.expectOne(REFRESH);
      expect(req.request.body).toEqual({ refreshToken: 'r2' });
      req.flush(tokenResponse({ refreshToken: 'r3' }));
      await done;
    });

    it.each(['INVALID_REFRESH_TOKEN', 'REFRESH_TOKEN_REUSED', 'AUTH_ACCOUNT_INACTIVE', 'ACCESS_NOT_GRANTED'])(
      'un fallo %s cierra la sesión y lo anota',
      async (code) => {
        await loginOk();
        const done = auth.refresh();
        const { status, body } = problem(code === 'ACCESS_NOT_GRANTED' ? 403 : 401, code);
        http.expectOne(REFRESH).flush(body, { status, statusText: 'x' });
        await expect(done).rejects.toMatchObject({ code });
        expect(auth.isAuthenticated()).toBe(false);
        expect(auth.accessToken()).toBeNull();
        expect(auth.endedBy()).toBe(code);
      },
    );

    it('un fallo transitorio (5xx) no cierra la sesión (AUTH-07)', async () => {
      await loginOk();
      const done = auth.refresh();
      const { status, body } = problem(500, 'INTERNAL_ERROR');
      http.expectOne(REFRESH).flush(body, { status, statusText: 'Server Error' });
      await expect(done).rejects.toMatchObject({ status: 500 });
      expect(auth.isAuthenticated()).toBe(true);
      expect(auth.endedBy()).toBeNull();
    });

    it('un 429 no cierra la sesión', async () => {
      await loginOk();
      const done = auth.refresh();
      const { status, body } = problem(429, 'TOO_MANY_REQUESTS', { retryAfterSeconds: 30 });
      http.expectOne(REFRESH).flush(body, { status, statusText: 'Too Many Requests' });
      await expect(done).rejects.toMatchObject({ retryAfterSeconds: 30 });
      expect(auth.isAuthenticated()).toBe(true);
    });

    it('renueva de forma proactiva 60 s antes de caducar (AUTH-05)', async () => {
      vi.useFakeTimers();
      await loginOk({ expiresIn: 900 });

      vi.advanceTimersByTime(839_000);
      http.expectNone(REFRESH);

      vi.advanceTimersByTime(1_000);
      const req = http.expectOne(REFRESH);
      req.flush(tokenResponse({ accessToken: fakeJwt({ email: 'renovado@local.test' }) }));
      await vi.advanceTimersByTimeAsync(0);
      expect(auth.claims()?.email).toBe('renovado@local.test');
    });

    it('si la renovación proactiva falla por red, reintenta con espera creciente sin cerrar la sesión', async () => {
      vi.useFakeTimers();
      await loginOk({ expiresIn: 900 });

      vi.advanceTimersByTime(840_000);
      http.expectOne(REFRESH).error(new ProgressEvent('error'));
      await vi.advanceTimersByTimeAsync(0);
      expect(auth.isAuthenticated()).toBe(true);

      await vi.advanceTimersByTimeAsync(5_000);
      http.expectOne(REFRESH).error(new ProgressEvent('error'));
      await vi.advanceTimersByTimeAsync(0);

      vi.advanceTimersByTime(9_999);
      http.expectNone(REFRESH);
      await vi.advanceTimersByTimeAsync(1);
      http.expectOne(REFRESH).flush(tokenResponse());
      await vi.advanceTimersByTimeAsync(0);
      expect(auth.isAuthenticated()).toBe(true);
    });
  });

  describe('restore', () => {
    it('restaura la sesión con un refresh (AUTH-04)', async () => {
      const done = auth.restore();
      http.expectOne(REFRESH).flush(tokenResponse());
      await done;
      expect(auth.isAuthenticated()).toBe(true);
    });

    it('sin sesión no lanza ni marca la sesión como terminada', async () => {
      const done = auth.restore();
      const { status, body } = problem(401, 'INVALID_REFRESH_TOKEN');
      http.expectOne(REFRESH).flush(body, { status, statusText: 'Unauthorized' });
      await done;
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.endedBy()).toBeNull();
    });
  });

  describe('logout', () => {
    it('borra la sesión al cerrar', async () => {
      await loginOk();
      const done = auth.logout();
      http.expectOne('http://api/api/v1/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
      await done;
      expect(auth.isAuthenticated()).toBe(false);
      expect(auth.endedBy()).toBeNull();
    });

    it('borra la sesión local aunque la llamada falle (AUTH-08)', async () => {
      await loginOk();
      const done = auth.logout();
      http.expectOne('http://api/api/v1/auth/logout').error(new ProgressEvent('error'));
      await done;
      expect(auth.isAuthenticated()).toBe(false);
    });

    it('logout-all usa su endpoint', async () => {
      await loginOk();
      const done = auth.logoutAll();
      http.expectOne('http://api/api/v1/auth/logout-all').flush(null, { status: 204, statusText: 'No Content' });
      await done;
      expect(auth.isAuthenticated()).toBe(false);
    });
  });
});
