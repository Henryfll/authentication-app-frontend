import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { UserDetail } from './user-detail';

const USER_URL = 'http://api/api/v1/admin/users/u1';
const ACCESS_URL = `${USER_URL}/access`;

const user = (status = 'ACTIVE', id = 'u1') => ({
  id,
  email: 'ada@local.test',
  firstName: 'Ada',
  lastName: 'Lovelace',
  status,
  emailVerified: false,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-02T10:00:00Z',
});
const access = (effective: boolean) => ({
  id: 'a1',
  userId: 'u1',
  application: { id: 'app1', code: 'auth-admin', name: 'Auth Admin' },
  status: effective ? 'ACTIVE' : 'SUSPENDED',
  effective,
  validFrom: '2026-12-01T00:00:00Z',
  validUntil: null,
  roles: [{ id: 'r1', code: 'AUDITOR' }],
  grantedBy: null,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
});

describe('UserDetail', () => {
  let fixture: ComponentFixture<UserDetail>;
  let http: HttpTestingController;
  let el: HTMLElement;

  async function setup(permissions = ['users:read', 'users:write', 'access:read'], selfId = 'me') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        { provide: AuthService, useValue: { hasPermission: (p: string) => permissions.includes(p), claims: () => ({ sub: selfId }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UserDetail);
    fixture.componentRef.setInput('userId', 'u1');
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }
  const loadUser = async (body: object = user(), accessBody: object[] | null = [access(true)]) => {
    http.expectOne(USER_URL).flush(body);
    await settle();
    if (accessBody) {
      http.expectOne(ACCESS_URL).flush(accessBody);
      await settle();
    }
  };
  const button = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === label)!;
  const choose = (id: string, value: string) => {
    const select = el.querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  const dialogText = () => el.querySelector('dialog')?.textContent ?? '';

  afterEach(() => http.verify());

  it('muestra los datos y los accesos con su vigencia', async () => {
    await setup();
    await loadUser(user(), [access(true), access(false)]);
    expect(el.querySelector('h1')?.textContent).toContain('ada@local.test');
    expect(el.textContent).toContain('Ada Lovelace');
    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Auth Admin');
    expect(rows[0]?.textContent).toContain('AUDITOR');
    expect(rows[0]?.textContent).toContain('Sin fin');
    expect(rows[0]?.textContent).toContain('Efectivo');
    expect(rows[1]?.textContent).toContain('No efectivo');
    expect(rows[1]?.textContent).toContain('Suspendido');
  });

  it('un usuario sin accesos lo indica', async () => {
    await setup();
    await loadUser(user(), []);
    expect(el.textContent).toContain('no tiene acceso a ninguna aplicación');
  });

  it('un usuario inexistente muestra «no encontrado» sin reintento (RF-04)', async () => {
    await setup();
    const { status, body } = problem(404, 'USER_NOT_FOUND');
    http.expectOne(USER_URL).flush(body, { status, statusText: 'Not Found' });
    await settle();
    expect(el.querySelector('h1')?.textContent).toContain('Usuario no encontrado');
    expect(el.textContent).not.toContain('Reintentar');
  });

  it('un error de carga permite reintentar', async () => {
    await setup();
    const { status, body } = problem(500, 'INTERNAL_ERROR');
    http.expectOne(USER_URL).flush(body, { status, statusText: 'Server Error' });
    await settle();
    button('Reintentar').click();
    await loadUser();
    expect(el.querySelector('h1')?.textContent).toContain('ada@local.test');
  });

  it('sin access:read no pide ni muestra los accesos; sin users:write no hay acciones', async () => {
    await setup(['users:read']);
    await loadUser(user(), null);
    http.expectNone(ACCESS_URL);
    expect(el.textContent).not.toContain('Accesos a aplicaciones');
    expect(el.textContent).not.toContain('Restablecer contraseña');
    expect(el.textContent).not.toContain('Estado de la cuenta');
  });

  it('un fallo al cargar los accesos se puede reintentar', async () => {
    await setup();
    http.expectOne(USER_URL).flush(user());
    await settle();
    const { status, body } = problem(500, 'INTERNAL_ERROR');
    http.expectOne(ACCESS_URL).flush(body, { status, statusText: 'Server Error' });
    await settle();
    expect(el.textContent).toContain('Inténtalo más tarde');
    button('Reintentar').click();
    http.expectOne(ACCESS_URL).flush([]);
    await settle();
    expect(el.textContent).toContain('no tiene acceso a ninguna aplicación');
  });

  describe('cambiar estado (RF-23)', () => {
    it('explica la consecuencia y no hace nada si se cancela', async () => {
      await setup();
      await loadUser();
      choose('status', 'LOCKED');
      await settle();
      button('Cambiar estado').click();
      await settle();
      expect(dialogText()).toContain('Bloquear a ada@local.test');
      expect(dialogText()).toContain('Se cerrarán todas sus sesiones');
      button('Cancelar').click();
      await settle();
      http.expectNone(`${USER_URL}/status`);
    });

    it('al confirmar envía el nuevo estado y actualiza la pantalla', async () => {
      await setup();
      await loadUser();
      choose('status', 'LOCKED');
      await settle();
      button('Cambiar estado').click();
      await settle();
      el.querySelector<HTMLButtonElement>('dialog .danger')!.click();
      await settle();

      const req = http.expectOne(`${USER_URL}/status`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ status: 'LOCKED' });
      req.flush(user('LOCKED'));
      await settle();
      expect(el.querySelector('dl')?.textContent).toContain('Bloqueada');
      expect(el.textContent).toContain('Estado cambiado a «Bloqueada»');
    });

    it('activar explica que se levanta el bloqueo temporal', async () => {
      await setup();
      await loadUser(user('LOCKED'));
      choose('status', 'ACTIVE');
      await settle();
      button('Cambiar estado').click();
      await settle();
      expect(dialogText()).toContain('Activar a ada@local.test');
      expect(dialogText()).toContain('bloqueo temporal');
    });

    it('el botón está deshabilitado sin elegir un estado y no ofrece el estado actual', async () => {
      await setup();
      await loadUser();
      expect(button('Cambiar estado').disabled).toBe(true);
      const options = Array.from(el.querySelectorAll<HTMLOptionElement>('#status option')).map((o) => o.value);
      expect(options).toEqual(['', 'LOCKED', 'DISABLED']);
    });

    it('en tu propia cuenta no ofrece bloquear ni deshabilitar', async () => {
      await setup(undefined, 'u1');
      await loadUser(user('LOCKED', 'u1'));
      const options = Array.from(el.querySelectorAll<HTMLOptionElement>('#status option')).map((o) => o.value);
      expect(options).toEqual(['', 'ACTIVE']);
      expect(el.textContent).toContain('Es tu propia cuenta');
    });

    it('muestra el error del servidor', async () => {
      await setup();
      await loadUser();
      choose('status', 'DISABLED');
      await settle();
      button('Cambiar estado').click();
      await settle();
      el.querySelector<HTMLButtonElement>('dialog .danger')!.click();
      await settle();
      const { status, body } = problem(409, 'CONFLICT');
      http.expectOne(`${USER_URL}/status`).flush(body, { status, statusText: 'Conflict' });
      await settle();
      expect(el.querySelector('.form-error')?.textContent).toContain('Otro usuario ha cambiado');
    });
  });

  describe('restablecer contraseña (RF-24)', () => {
    const type = (value: string) => {
      const input = el.querySelector<HTMLInputElement>('#newPassword')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };

    it('rechaza una contraseña corta sin abrir la confirmación', async () => {
      await setup();
      await loadUser();
      type('corta');
      button('Restablecer contraseña').click();
      await settle();
      expect(el.querySelector('#newPassword-error')?.textContent).toContain('entre 12 y 128');
      expect(el.querySelector('dialog[open]')).toBeNull();
      http.expectNone(`${USER_URL}/password`);
    });

    it('confirma que se cierran todas sus sesiones y restablece', async () => {
      await setup();
      await loadUser();
      type('nueva-contraseña-larga-1');
      button('Restablecer contraseña').click();
      await settle();
      expect(dialogText()).toContain('Se cerrarán todas sus sesiones');
      el.querySelector<HTMLButtonElement>('dialog .danger')!.click();
      await settle();

      const req = http.expectOne(`${USER_URL}/password`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ newPassword: 'nueva-contraseña-larga-1' });
      req.flush(null, { status: 204, statusText: 'No Content' });
      await settle();
      expect(el.textContent).toContain('Contraseña restablecida. Se han cerrado todas sus sesiones.');
      expect(el.querySelector<HTMLInputElement>('#newPassword')!.value).toBe('nueva-contraseña-larga-1');
    });

    it('si se cancela no envía nada', async () => {
      await setup();
      await loadUser();
      type('nueva-contraseña-larga-1');
      button('Restablecer contraseña').click();
      await settle();
      button('Cancelar').click();
      await settle();
      http.expectNone(`${USER_URL}/password`);
    });

    it('PASSWORD_POLICY_VIOLATION se muestra en el campo', async () => {
      await setup();
      await loadUser();
      type('contraseña-comun-123');
      button('Restablecer contraseña').click();
      await settle();
      el.querySelector<HTMLButtonElement>('dialog .danger')!.click();
      await settle();
      const { status, body } = problem(400, 'PASSWORD_POLICY_VIOLATION');
      http.expectOne(`${USER_URL}/password`).flush(body, { status, statusText: 'Bad Request' });
      await settle();
      expect(el.querySelector('#newPassword-error')?.textContent).toContain('común');
    });

    it('«Generar» rellena y muestra una contraseña válida', async () => {
      await setup();
      await loadUser();
      button('Generar').click();
      await settle();
      const input = el.querySelector<HTMLInputElement>('#newPassword')!;
      expect(input.type).toBe('text');
      expect(input.value).toHaveLength(20);
    });
  });
  it('con access:write y applications:read permite elegir una aplicación y continuar a conceder el acceso', async () => {
    await setup(['users:read', 'users:write', 'access:read', 'access:write', 'applications:read']);
    await loadUser();
    http.expectOne((r) => r.url === 'http://api/api/v1/admin/applications').flush({
      content: [{ id: 'a9', code: 'facturas', name: 'Facturas' }], page: 0, size: 20, totalElements: 1, totalPages: 1,
    });
    await settle();
    expect(el.querySelector('#grant-app')).not.toBeNull();
    expect(el.querySelector('.grant a')).toBeNull();
    choose('grant-app', 'a9');
    await settle();
    const link = el.querySelector<HTMLAnchorElement>('.grant a')!;
    expect(link.getAttribute('href')).toBe('/aplicaciones/a9/accesos?usuario=u1');
    // Y cada acceso existente se edita en la pantalla de accesos de su aplicación.
    expect(el.querySelector('tbody a.button')?.getAttribute('href')).toContain('/accesos?usuario=u1');
  });

  it('sin access:write no ofrece conceder ni editar accesos', async () => {
    await setup();
    await loadUser();
    expect(el.querySelector('#grant-app')).toBeNull();
    expect(el.querySelector('tbody a.button')).toBeNull();
  });
});
