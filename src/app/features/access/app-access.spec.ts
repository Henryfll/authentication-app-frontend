import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { AppAccess, toLocalInput } from './app-access';

const BASE = 'http://api/api/v1/admin/applications/a1';
const app = (code = 'facturas') => ({ id: 'a1', code, name: 'Facturas', description: null, status: 'ACTIVE', selfRegistration: false, defaultRoleId: null, createdAt: '', updatedAt: '' });
const role = { id: 'r1', applicationId: 'a1', code: 'BILLING', name: 'Facturación', description: null, permissions: [], createdAt: '', updatedAt: '' };
const access = (userId: string, over: object = {}) => ({
  id: `acc-${userId}`, userId, application: { id: 'a1', code: 'facturas', name: 'Facturas' }, status: 'ACTIVE', effective: true,
  validFrom: '2026-12-01T10:00:00Z', validUntil: null, roles: [{ id: 'r1', code: 'BILLING', name: 'Facturación' }],
  grantedBy: null, createdAt: '', updatedAt: '', ...over,
});
const page = (content: object[]) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: 1 });
const user = (id: string, email: string) => ({ id, email, status: 'ACTIVE' });

describe('AppAccess', () => {
  let fixture: ComponentFixture<AppAccess>;
  let http: HttpTestingController;
  let el: HTMLElement;

  async function setup(opts: { write?: boolean; users?: boolean } = {}) {
    const { write = true, users = true } = opts;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        {
          provide: AuthService,
          useValue: {
            hasPermission: (p: string) => (p === 'access:write' ? write : p === 'users:read' ? users : true),
            claims: () => ({ sub: 'me' }),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AppAccess);
    fixture.componentRef.setInput('appId', 'a1');
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }
  const load = async (items: object[], code = 'facturas', emails: Record<string, string> = { u1: 'ana@example.test', me: 'yo@example.test' }) => {
    http.expectOne(BASE).flush(app(code));
    await settle();
    http.expectOne((r) => r.url === `${BASE}/access`).flush(page(items));
    http.expectOne(`${BASE}/roles`).flush([role]);
    await settle();
    for (const [id, email] of Object.entries(emails)) {
      const req = http.match(`http://api/api/v1/admin/users/${id}`)[0];
      req?.flush(user(id, email));
    }
    await settle();
  };
  const buttons = (text: string) => [...el.querySelectorAll('button')].filter((b) => b.textContent?.includes(text));
  const click = async (text: string, root: ParentNode = el) => {
    [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click();
    await settle();
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('section form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const set = async (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };

  afterEach(() => http.verify());

  it('lista los accesos con correo, roles y la insignia Efectivo / No efectivo', async () => {
    await setup();
    await load([access('u1'), access('u2', { effective: false, status: 'SUSPENDED' })], 'facturas', { u1: 'ana@example.test', u2: 'beto@example.test' });
    expect(el.textContent).toContain('ana@example.test');
    expect(el.textContent).toContain('BILLING');
    const badges = [...el.querySelectorAll('tbody .badge')].map((b) => b.textContent?.trim());
    expect(badges).toEqual(['Efectivo', 'No efectivo']);
  });

  it('el filtro por estado vuelve a pedir la lista con status', async () => {
    await setup();
    await load([]);
    const select = el.querySelector<HTMLSelectElement>('#filter-status')!;
    select.value = 'REVOKED';
    select.dispatchEvent(new Event('change'));
    await settle();
    const req = http.expectOne((r) => r.url === `${BASE}/access`);
    expect(req.request.params.get('status')).toBe('REVOKED');
    req.flush(page([]));
  });

  it('sin access:write no hay acciones', async () => {
    await setup({ write: false });
    await load([access('u1')]);
    expect(buttons('Conceder acceso').length).toBe(0);
    expect(buttons('Revocar').length).toBe(0);
  });

  it('concede un acceso nuevo (201) buscando al usuario por correo', async () => {
    await setup();
    await load([]);
    await click('Conceder acceso');
    await set('#user-search', 'ana');
    await click('Buscar');
    const search = http.expectOne((r) => r.url === 'http://api/api/v1/admin/users');
    expect(search.request.params.get('email')).toBe('ana');
    search.flush({ content: [user('u1', 'ana@example.test')], page: 0, size: 20, totalElements: 1, totalPages: 1 });
    await settle();
    await click('ana@example.test');
    el.querySelector<HTMLInputElement>('fieldset input[type=checkbox]')!.click();
    await settle();
    await submit();
    const req = http.expectOne({ method: 'PUT', url: `${BASE}/access/u1` });
    expect(req.request.body).toEqual({ roleIds: ['r1'], status: 'ACTIVE' });
    req.flush(access('u1'), { status: 201, statusText: 'Created' });
    await settle();
    http.expectOne((r) => r.url === `${BASE}/access`).flush(page([access('u1')]));
    await settle();
    expect(el.textContent).toContain('Acceso concedido a ana@example.test');
  });

  it('edita un acceso existente (200) y lo comunica como actualizado', async () => {
    await setup();
    await load([access('u1')]);
    await click('Editar');
    await submit();
    const req = http.expectOne({ method: 'PUT', url: `${BASE}/access/u1` });
    expect(req.request.body.roleIds).toEqual(['r1']);
    expect(req.request.body.validFrom).toBeDefined();
    req.flush(access('u1'));
    await settle();
    http.expectOne((r) => r.url === `${BASE}/access`).flush(page([access('u1')]));
    await settle();
    expect(el.textContent).toContain('Acceso de ana@example.test actualizado');
  });

  it('no deja guardar si el fin no es posterior al inicio', async () => {
    await setup();
    await load([access('u1')]);
    await click('Editar');
    await set('#valid-from', '2026-12-10T10:00');
    await set('#valid-until', '2026-12-09T10:00');
    expect(el.querySelector('#dates-error')?.textContent).toContain('posterior');
    expect(el.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true);
  });

  it('suspender pide confirmación y avisa de que cierra sesiones', async () => {
    await setup();
    await load([access('u1')]);
    await click('Editar');
    const select = el.querySelector<HTMLSelectElement>('#grant-status')!;
    select.value = 'SUSPENDED';
    select.dispatchEvent(new Event('change'));
    await settle();
    await submit();
    expect(el.querySelector('dialog')?.textContent).toContain('cierra las sesiones');
    await click('Cancelar', el.querySelector('dialog')!);
    http.expectNone({ method: 'PUT', url: `${BASE}/access/u1` });
  });

  it('revocar confirma, llama a DELETE y recarga', async () => {
    await setup();
    await load([access('u1')]);
    await click('Revocar');
    el.querySelector<HTMLButtonElement>('dialog .danger')!.click();
    await settle();
    http.expectOne({ method: 'DELETE', url: `${BASE}/access/u1` }).flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    http.expectOne((r) => r.url === `${BASE}/access`).flush(page([access('u1', { status: 'REVOKED', effective: false })]));
    await settle();
    expect(el.textContent).toContain('revocado');
  });

  describe('auth-admin (RF-43, L19)', () => {
    it('no ofrece revocar el propio acceso y marca «Tú»', async () => {
      await setup();
      await load([access('me'), access('u1')], 'auth-admin');
      expect(el.querySelector('h1')?.textContent).toContain('Administradores de la plataforma');
      const own = [...el.querySelectorAll('tbody tr')].find((r) => r.textContent?.includes('Tú'))!;
      expect(own.textContent).not.toContain('Revocar');
      const other = [...el.querySelectorAll('tbody tr')].find((r) => r.textContent?.includes('ana@'))!;
      expect(other.textContent).toContain('Revocar');
    });

    it('al editar el propio acceso solo ofrece Activo', async () => {
      await setup();
      await load([access('me')], 'auth-admin');
      await click('Editar');
      expect([...el.querySelectorAll('#grant-status option')].map((o) => o.textContent?.trim())).toEqual(['Activo']);
    });

    it('revocar a otro administrador exige escribir su correo', async () => {
      await setup();
      await load([access('u1')], 'auth-admin');
      await click('Revocar');
      const dialog = el.querySelector('dialog')!;
      const confirmButton = dialog.querySelector<HTMLButtonElement>('.danger')!;
      expect(dialog.textContent).toContain('último SUPER_ADMIN');
      expect(confirmButton.disabled).toBe(true);
      const typed = dialog.querySelector<HTMLInputElement>('.typed')!;
      typed.value = 'otro@example.test';
      typed.dispatchEvent(new Event('input'));
      await settle();
      expect(confirmButton.disabled).toBe(true);
      typed.value = 'ana@example.test';
      typed.dispatchEvent(new Event('input'));
      await settle();
      expect(confirmButton.disabled).toBe(false);
      confirmButton.click();
      await settle();
      http.expectOne({ method: 'DELETE', url: `${BASE}/access/u1` }).flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      http.expectOne((r) => r.url === `${BASE}/access`).flush(page([]));
    });
  });

  describe('?usuario= (desde la ficha del usuario)', () => {
    const open = async (userId: string) => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
          { provide: AuthService, useValue: { hasPermission: () => true, claims: () => ({ sub: 'me' }) } },
        ],
      });
      http = TestBed.inject(HttpTestingController);
      fixture = TestBed.createComponent(AppAccess);
      fixture.componentRef.setInput('appId', 'a1');
      fixture.componentRef.setInput('usuario', userId);
      el = fixture.nativeElement as HTMLElement;
      await settle();
      http.expectOne(BASE).flush(app());
      await settle();
    };

    it('si el usuario ya tiene acceso, abre el editor con su configuración', async () => {
      await open('u1');
      http.expectOne((r) => r.url === `${BASE}/access`).flush(page([]));
      http.expectOne(`${BASE}/roles`).flush([role]);
      http.expectOne(`${BASE}/access/u1`).flush(access('u1', { status: 'SUSPENDED' }));
      http.match('http://api/api/v1/admin/users/u1').forEach((r) => r.flush(user('u1', 'ana@example.test')));
      await settle();
      expect(el.querySelector('#editor-title')?.textContent).toContain('Editar acceso de ana@example.test');
      expect(el.querySelector<HTMLSelectElement>('#grant-status')!.value).toBe('SUSPENDED');
      expect(el.querySelector<HTMLInputElement>('fieldset input[type=checkbox]')!.checked).toBe(true);
    });

    it('si no tiene acceso (404), abre el editor para concederlo', async () => {
      await open('u1');
      http.expectOne((r) => r.url === `${BASE}/access`).flush(page([]));
      http.expectOne(`${BASE}/roles`).flush([role]);
      http.expectOne(`${BASE}/access/u1`).flush(problem(404, 'ACCESS_NOT_FOUND').body, { status: 404, statusText: 'Not Found' });
      http.match('http://api/api/v1/admin/users/u1').forEach((r) => r.flush(user('u1', 'ana@example.test')));
      await settle();
      expect(el.querySelector('#editor-title')?.textContent).toContain('Conceder acceso');
      expect(el.textContent).toContain('ana@example.test');
      expect(el.querySelector('#grant-status')).not.toBeNull();
    });
  });

  it('un 404 muestra «Aplicación no encontrada»', async () => {
    await setup();
    http.expectOne(BASE).flush(problem(404, 'APPLICATION_NOT_FOUND').body, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(el.querySelector('h1')?.textContent).toContain('Aplicación no encontrada');
  });

  it('toLocalInput convierte una fecha ISO y tolera vacíos', () => {
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('2026-12-01T10:30:00Z')).toMatch(/^2026-12-0\dT\d\d:\d\d$/);
  });
});
