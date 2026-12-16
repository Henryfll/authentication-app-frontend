import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '../config/app-config';
import { fakeJwt, problem, tokenResponse } from './auth-testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

const API = 'http://api/api/v1/admin/users';
const REFRESH = 'http://api/api/v1/auth/refresh';

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;
  let auth: AuthService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'auth-admin-web' } } },
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);

    const login = auth.login('admin@local.test', 'secreto-largo-123');
    http.expectOne('http://api/api/v1/auth/login').flush(tokenResponse({}, { jti: 'a' }));
    await login;
  });

  afterEach(() => http.verify());

  it('adjunta el token y las credenciales a la API', () => {
    void firstValueFrom(client.get(API));
    const req = http.expectOne(API);
    expect(req.request.headers.get('Authorization')).toBe(`Bearer ${auth.accessToken()}`);
    expect(req.request.withCredentials).toBe(true);
    req.flush([]);
  });

  it('no envía el token a terceros (AUTH-11)', () => {
    void firstValueFrom(client.get('https://tercero.example.com/api/x'));
    const req = http.expectOne('https://tercero.example.com/api/x');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.withCredentials).toBe(false);
    req.flush({});
  });

  it('renueva y repite una vez tras 401 INVALID_TOKEN (AUTH-05)', async () => {
    const result = firstValueFrom(client.get<string[]>(API));
    const { status, body } = problem(401, 'INVALID_TOKEN');
    http.expectOne(API).flush(body, { status, statusText: 'Unauthorized' });

    const newToken = fakeJwt({ jti: 'b' });
    await vi.waitFor(() => http.expectOne(REFRESH).flush(tokenResponse({ accessToken: newToken })));

    const retry = await vi.waitFor(() => http.expectOne(API));
    expect(retry.request.headers.get('Authorization')).toBe(`Bearer ${newToken}`);
    retry.flush(['ok']);
    expect(await result).toEqual(['ok']);
  });

  it('no repite más de una vez', async () => {
    const result = firstValueFrom(client.get(API)).catch((e: unknown) => e);
    const { status, body } = problem(401, 'INVALID_TOKEN');
    http.expectOne(API).flush(body, { status, statusText: 'Unauthorized' });
    await vi.waitFor(() => http.expectOne(REFRESH).flush(tokenResponse()));
    const retry = await vi.waitFor(() => http.expectOne(API));
    retry.flush(body, { status, statusText: 'Unauthorized' });
    expect(await result).toMatchObject({ status: 401 });
    http.expectNone(REFRESH);
  });

  it('renueva y repite una vez tras 403 INSUFFICIENT_PERMISSIONS (AUTZ-03)', async () => {
    const result = firstValueFrom(client.get<string[]>(API));
    const { status, body } = problem(403, 'INSUFFICIENT_PERMISSIONS');
    http.expectOne(API).flush(body, { status, statusText: 'Forbidden' });
    await vi.waitFor(() => http.expectOne(REFRESH).flush(tokenResponse()));
    (await vi.waitFor(() => http.expectOne(API))).flush(['ok']);
    expect(await result).toEqual(['ok']);
  });

  it('otros errores pasan sin renovar', async () => {
    const result = firstValueFrom(client.get(API)).catch((e: unknown) => e);
    const { status, body } = problem(404, 'USER_NOT_FOUND');
    http.expectOne(API).flush(body, { status, statusText: 'Not Found' });
    expect(await result).toMatchObject({ status: 404 });
    http.expectNone(REFRESH);
  });
});
