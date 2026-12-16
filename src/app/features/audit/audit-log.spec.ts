import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { AuditLog } from './audit-log';

const API = 'http://api/api/v1/admin';
const U1 = '11111111-1111-4111-8111-111111111111';
const event = (over: object = {}) => ({
  id: 'e1', type: 'LOGIN_FAILED', actorUserId: null, targetUserId: U1, applicationId: 'a1', ipAddress: '10.0.0.1',
  details: { reason: 'INVALID_PASSWORD' }, createdAt: '2026-12-01T10:00:00Z', ...over,
});
const page = (content: object[], totalPages = 1) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages });
const app = { id: 'a1', code: 'facturas', name: 'Facturas' };

describe('AuditLog', () => {
  let fixture: ComponentFixture<AuditLog>;
  let http: HttpTestingController;
  let el: HTMLElement;

  async function setup(perms: string[] = ['audit:read', 'users:read', 'applications:read']) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        { provide: AuthService, useValue: { hasPermission: (p: string) => perms.includes(p) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AuditLog);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }
  const audit = () => http.expectOne((r) => r.url === `${API}/audit-events`);
  const load = async (events: object[] = [event()], canApps = true, canUsers = true) => {
    if (canApps) http.expectOne((r) => r.url === `${API}/applications`).flush({ ...page([app]), content: [app] });
    audit().flush(page(events));
    await settle();
    if (canUsers) http.match(`${API}/users/${U1}`).forEach((r) => r.flush({ id: U1, email: 'ana@example.test' }));
    await settle();
  };
  const set = async (selector: string, value: string, type = 'input') => {
    const control = el.querySelector<HTMLInputElement>(selector)!;
    control.value = value;
    control.dispatchEvent(new Event(type));
    await settle();
  };
  const search = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };

  afterEach(() => http.verify());

  it('traduce el evento y resuelve usuario y aplicación', async () => {
    await setup();
    await load();
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain('Inicio de sesión fallido');
    expect(row).toContain('ana@example.test');
    expect(row).toContain('facturas');
    expect(row).toContain('10.0.0.1');
  });

  it('sin users:read ni applications:read muestra identificadores y no hace esas peticiones', async () => {
    await setup(['audit:read']);
    await load([event()], false, false);
    const row = el.querySelector('tbody tr')!.textContent!;
    expect(row).toContain(U1);
    expect(row).toContain('a1');
  });

  it('el detalle muestra details como texto, sin interpretar HTML, y traduce el motivo', async () => {
    await setup();
    await load([event({ details: { reason: 'INVALID_PASSWORD', note: '<img src=x onerror=alert(1)>' } })]);
    el.querySelector<HTMLButtonElement>('tbody button')!.click();
    await settle();
    const pre = el.querySelector('pre.details')!;
    expect(pre.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(pre.querySelector('img')).toBeNull();
    expect(el.querySelector('section')?.textContent).toContain('Contraseña incorrecta');
  });

  it('un evento sin detalles lo indica', async () => {
    await setup();
    await load([event({ type: 'LOGOUT', details: {} })]);
    el.querySelector<HTMLButtonElement>('tbody button')!.click();
    await settle();
    expect(el.querySelector('section')?.textContent).toContain('no tiene detalles');
  });

  it('los filtros viajan como parámetros y las fechas en ISO', async () => {
    await setup();
    await load();
    await set('#f-type', 'USER_CREATED', 'change');
    await set('#f-user', U1);
    await set('#f-from', '2026-12-01T00:00');
    await set('#f-to', '2026-12-02T00:00');
    await search();
    const req = audit();
    expect(req.request.params.get('type')).toBe('USER_CREATED');
    expect(req.request.params.get('userId')).toBe(U1);
    expect(req.request.params.get('from')).toMatch(/^2026-12-0\dT.*Z$/);
    expect(req.request.params.get('to')).toMatch(/^2026-12-0\dT.*Z$/);
    expect(req.request.params.get('page')).toBe('0');
    req.flush(page([]));
    await settle();
    expect(el.textContent).toContain('No hay eventos');
  });

  it('no busca con un identificador mal formado ni con un rango invertido', async () => {
    await setup();
    await load();
    await set('#f-user', 'no-es-uuid');
    expect(el.textContent).toContain('Debe ser un identificador');
    await search();
    await set('#f-user', '');
    await set('#f-from', '2026-12-02T00:00');
    await set('#f-to', '2026-12-01T00:00');
    expect(el.textContent).toContain('debe ser posterior');
    await search();
    http.expectNone((r) => r.url === `${API}/audit-events`);
  });

  it('pagina', async () => {
    await setup();
    http.expectOne((r) => r.url === `${API}/applications`).flush(page([app]));
    audit().flush(page([event()], 3));
    await settle();
    http.match(`${API}/users/${U1}`).forEach((r) => r.flush({ id: U1, email: 'a@b.c' }));
    [...el.querySelectorAll<HTMLButtonElement>('nav button')].find((b) => b.textContent?.includes('Siguiente'))!.click();
    await settle();
    const req = audit();
    expect(req.request.params.get('page')).toBe('1');
    req.flush(page([]));
  });

  it('un 400 se muestra con mensaje y permite reintentar', async () => {
    await setup(['audit:read']);
    const { status, body } = problem(400, 'VALIDATION_ERROR');
    audit().flush(body, { status, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Revisa los campos');
    expect([...el.querySelectorAll('button')].some((b) => b.textContent?.includes('Reintentar'))).toBe(true);
  });
});
