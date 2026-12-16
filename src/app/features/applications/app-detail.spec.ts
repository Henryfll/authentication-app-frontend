import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { AppDetail } from './app-detail';

const BASE = 'http://api/api/v1/admin/applications/a1';

const app = (over: object = {}) => ({
  id: 'a1',
  code: 'facturas',
  name: 'Facturas',
  description: 'Gestión de facturas',
  status: 'ACTIVE',
  selfRegistration: false,
  defaultRoleId: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...over,
});
const client = (over: object = {}) => ({
  id: 'c1',
  applicationId: 'a1',
  clientId: 'facturas-web',
  name: 'Facturas Web',
  platform: 'WEB',
  refreshDelivery: 'COOKIE',
  confidential: false,
  allowedOrigins: ['http://localhost:4200'],
  accessTokenTtlSeconds: 900,
  refreshTokenTtlSeconds: 604800,
  status: 'ACTIVE',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
  ...over,
});
const role = { id: 'r1', applicationId: 'a1', code: 'ADMIN', name: 'Administrador', description: null, permissions: [], createdAt: '', updatedAt: '' };

describe('AppDetail', () => {
  let fixture: ComponentFixture<AppDetail>;
  let http: HttpTestingController;
  let el: HTMLElement;

  async function setup(canWrite = true) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        { provide: AuthService, useValue: { hasPermission: () => canWrite } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AppDetail);
    fixture.componentRef.setInput('appId', 'a1');
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }
  const load = async (appBody: object = app(), clients: object[] = [client()]) => {
    http.expectOne(BASE).flush(appBody);
    await settle();
    http.expectOne(`${BASE}/clients`).flush(clients);
    http.expectOne(`${BASE}/roles`).flush([role]);
    await settle();
  };
  const button = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === label)!;
  const set = (id: string, value: string) => {
    const field = el.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input'));
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };

  afterEach(() => http.verify());

  it('muestra los datos y los clientes con sus orígenes', async () => {
    await setup();
    await load();
    expect(el.querySelector('h1')?.textContent).toContain('Facturas');
    expect(el.querySelector<HTMLInputElement>('#name')!.value).toBe('Facturas');
    const row = el.querySelector('tbody tr')!;
    expect(row.textContent).toContain('facturas-web');
    expect(row.textContent).toContain('Cookie (mismo sitio)');
    expect(row.textContent).toContain('http://localhost:4200');
  });

  it('una aplicación sin clientes lo indica', async () => {
    await setup();
    await load(app(), []);
    expect(el.textContent).toContain('no tiene clientes');
  });

  it('aplicación inexistente: «no encontrada» sin reintento', async () => {
    await setup();
    const { status, body } = problem(404, 'APPLICATION_NOT_FOUND');
    http.expectOne(BASE).flush(body, { status, statusText: 'Not Found' });
    await settle();
    expect(el.querySelector('h1')?.textContent).toContain('Aplicación no encontrada');
    expect(el.textContent).not.toContain('Reintentar');
  });

  it('sin applications:write es de solo lectura', async () => {
    await setup(false);
    await load();
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).not.toContain('Nuevo cliente');
    expect(el.textContent).not.toContain('Rotar secreto');
  });

  describe('editar (RF-32)', () => {
    it('envía solo los campos que cambian', async () => {
      await setup();
      await load();
      set('name', 'Facturación');
      await submit();
      const req = http.expectOne(BASE);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ name: 'Facturación' });
      req.flush(app({ name: 'Facturación' }));
      await settle();
      expect(el.textContent).toContain('Cambios guardados.');
    });

    it('sin cambios no llama al servidor', async () => {
      await setup();
      await load();
      await submit();
      expect(el.textContent).toContain('No hay cambios');
    });

    it('no permite vaciar una descripción guardada', async () => {
      await setup();
      await load();
      set('description', '');
      await submit();
      http.expectNone(BASE);
      expect(el.querySelector('#description-error')?.textContent).toContain('no se puede dejar vacía');
    });

    it('activar el auto-registro exige un rol por defecto', async () => {
      await setup();
      await load();
      el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
      await settle();
      await submit();
      http.expectNone(BASE);
      expect(el.querySelector('#role-error')?.textContent).toContain('rol por defecto');

      set('defaultRoleId', 'r1');
      await settle();
      await submit();
      const req = http.expectOne(BASE);
      expect(req.request.body).toEqual({ selfRegistration: true, defaultRoleId: 'r1' });
      req.flush(app({ selfRegistration: true, defaultRoleId: 'r1' }));
    });

    it('desactivar pide confirmación y explica que impide el login', async () => {
      await setup();
      await load();
      set('status', 'INACTIVE');
      await submit();
      expect(el.querySelector('dialog')?.textContent).toContain('impide iniciar sesión en todos sus clientes');
      button('Cancelar').click();
      await settle();
      http.expectNone(BASE);

      await submit();
      el.querySelector<HTMLButtonElement>('dialog .danger')!.click();
      await settle();
      const req = http.expectOne(BASE);
      expect(req.request.body).toEqual({ status: 'INACTIVE' });
      req.flush(app({ status: 'INACTIVE' }));
    });

    it('la aplicación de la plataforma no se puede desactivar', async () => {
      await setup();
      await load(app({ code: 'auth-admin', name: 'Auth Admin' }));
      expect(el.textContent).toContain('aplicación de la propia plataforma');
      expect(el.querySelector<HTMLOptionElement>('#status option[value=INACTIVE]')!.disabled).toBe(true);
    });

    it('muestra el error del servidor', async () => {
      await setup();
      await load();
      set('name', 'Otro');
      await submit();
      const { status, body } = problem(409, 'CONFLICT');
      http.expectOne(BASE).flush(body, { status, statusText: 'Conflict' });
      await settle();
      expect(el.querySelector('.form-error')?.textContent).toContain('Otro usuario ha cambiado');
    });
  });

  describe('rotar el secreto (RF-34)', () => {
    const service = client({ id: 'c2', platform: 'SERVICE', confidential: true, name: 'Worker', clientId: 'facturas-svc', allowedOrigins: [] });

    it('solo se ofrece en clientes SERVICE', async () => {
      await setup();
      await load(app(), [client(), service]);
      expect(el.querySelectorAll('tbody tr')[0]?.textContent).not.toContain('Rotar secreto');
      expect(el.querySelectorAll('tbody tr')[1]?.textContent).toContain('Rotar secreto');
    });

    it('confirma, rota y muestra el secreto una sola vez', async () => {
      await setup();
      await load(app(), [service]);
      button('Rotar secreto').click();
      await settle();
      expect(el.querySelector('dialog')?.textContent).toContain('El secreto anterior deja de valer ya');
      el.querySelector<HTMLButtonElement>('app-confirm-dialog .danger')!.click();
      await settle();

      const req = http.expectOne(`${BASE}/clients/c2/secret`);
      expect(req.request.method).toBe('POST');
      req.flush({ ...service, clientSecret: 'nuevo-secreto-123' });
      await settle();
      const secret = el.querySelector<HTMLInputElement>('app-secret-dialog input[readonly]')!;
      expect(secret.value).toBe('nuevo-secreto-123');

      el.querySelector<HTMLInputElement>('app-secret-dialog input[type=checkbox]')!.click();
      await settle();
      Array.from(el.querySelectorAll<HTMLButtonElement>('app-secret-dialog button')).find((b) => b.textContent?.trim() === 'Cerrar')!.click();
      await settle();
      expect(el.innerHTML).not.toContain('nuevo-secreto-123');
    });

    it('si se cancela no rota nada', async () => {
      await setup();
      await load(app(), [service]);
      button('Rotar secreto').click();
      await settle();
      button('Cancelar').click();
      await settle();
      http.expectNone(`${BASE}/clients/c2/secret`);
    });
  });
});
