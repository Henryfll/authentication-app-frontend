import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { AppRoles } from './app-roles';

const BASE = 'http://api/api/v1/admin/applications/a1';
const app = { id: 'a1', code: 'facturas', name: 'Facturas', description: null, status: 'ACTIVE', selfRegistration: false, defaultRoleId: null, createdAt: '', updatedAt: '' };
const perm = (id: string, code: string) => ({ id, code, description: null, createdAt: '' });
const read = perm('p1', 'invoice:read');
const write = perm('p2', 'invoice:write');
const role = (permissions: object[] = [read, write]) => ({
  id: 'r1', applicationId: 'a1', code: 'BILLING', name: 'Facturación', description: null, permissions, createdAt: '', updatedAt: '',
});

describe('AppRoles', () => {
  let fixture: ComponentFixture<AppRoles>;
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
    fixture = TestBed.createComponent(AppRoles);
    fixture.componentRef.setInput('appId', 'a1');
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }
  const load = async (roles: object[] = [role()]) => {
    http.expectOne(BASE).flush(app);
    await settle();
    http.expectOne(`${BASE}/permissions`).flush([read, write]);
    http.expectOne(`${BASE}/roles`).flush(roles);
    await settle();
  };
  const type = async (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  const click = async (text: string) => {
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(text))!.click();
    await settle();
  };

  const saveEditor = async () => {
    el.querySelector<HTMLFormElement>('.editor')!.dispatchEvent(new Event('submit'));
    await settle();
  };

  afterEach(() => http.verify());

  it('lista permisos y roles con sus permisos', async () => {
    await setup();
    await load();
    expect(el.textContent).toContain('invoice:read');
    expect(el.textContent).toContain('BILLING');
    expect(el.querySelectorAll('.chips code').length).toBe(2);
  });

  it('muestra «no encontrada» ante un 404', async () => {
    await setup();
    http.expectOne(BASE).flush(problem(404, 'APPLICATION_NOT_FOUND').body, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(el.querySelector('h1')?.textContent).toContain('Aplicación no encontrada');
  });

  it('sin applications:write no ofrece crear ni editar', async () => {
    await setup(false);
    await load();
    expect(el.querySelector('form')).toBeNull();
    expect(el.textContent).not.toContain('Editar permisos');
  });

  it('rechaza un código de permiso sin formato recurso:accion', async () => {
    await setup();
    await load();
    await type('#permission-code', 'Invoice');
    await click('Crear permiso');
    http.expectNone(`${BASE}/permissions`);
    expect(el.textContent).toContain('El código no cumple el formato');
  });

  it('crea un permiso y recarga el catálogo', async () => {
    await setup();
    await load();
    await type('#permission-code', 'invoice:delete');
    await click('Crear permiso');
    const req = http.expectOne({ method: 'POST', url: `${BASE}/permissions` });
    expect(req.request.body).toEqual({ code: 'invoice:delete' });
    req.flush(perm('p3', 'invoice:delete'), { status: 201, statusText: 'Created' });
    await settle();
    http.expectOne({ method: 'GET', url: `${BASE}/permissions` }).flush([read, write, perm('p3', 'invoice:delete')]);
    await settle();
    expect(el.textContent).toContain('Permiso «invoice:delete» creado');
    expect(el.textContent).toContain('invoice:delete');
  });

  it('un permiso duplicado se señala en el campo', async () => {
    await setup();
    await load();
    await type('#permission-code', 'invoice:read');
    await click('Crear permiso');
    http.expectOne({ method: 'POST', url: `${BASE}/permissions` }).flush(problem(409, 'PERMISSION_ALREADY_EXISTS').body, { status: 409, statusText: 'Conflict' });
    await settle();
    expect(el.querySelector('#permission-code-error')?.textContent).toContain('Ese código ya existe');
  });

  it('crea un rol con permisos iniciales', async () => {
    await setup();
    await load([]);
    await type('#role-code', 'AUDITOR');
    await type('#role-name', 'Auditor');
    const boxes = el.querySelectorAll<HTMLInputElement>('fieldset input[type=checkbox]');
    boxes[0].click();
    await settle();
    await click('Crear rol');
    const req = http.expectOne({ method: 'POST', url: `${BASE}/roles` });
    expect(req.request.body).toEqual({ code: 'AUDITOR', name: 'Auditor', permissionIds: ['p1'] });
    req.flush(role([read]), { status: 201, statusText: 'Created' });
    await settle();
    http.expectOne({ method: 'GET', url: `${BASE}/roles` }).flush([role([read])]);
    await settle();
    expect(el.textContent).toContain('Rol «BILLING» creado');
  });

  it('rechaza un código de rol en minúsculas', async () => {
    await setup();
    await load();
    await type('#role-code', 'auditor');
    await type('#role-name', 'Auditor');
    await click('Crear rol');
    http.expectNone({ method: 'POST', url: `${BASE}/roles` });
    expect(el.textContent).toContain('El código no cumple las reglas');
  });

  it('añadir permisos a un rol envía el conjunto completo sin pedir confirmación', async () => {
    await setup();
    await load([role([read])]);
    await click('Editar permisos');
    el.querySelectorAll<HTMLInputElement>('.editor input[type=checkbox]')[1].click();
    await settle();
    await saveEditor();
    const req = http.expectOne({ method: 'PUT', url: `${BASE}/roles/r1/permissions` });
    expect(req.request.body).toEqual({ permissionIds: ['p1', 'p2'] });
    req.flush(role());
    await settle();
    expect(el.querySelector('.editor')).toBeNull();
    expect(el.querySelectorAll('.chips code').length).toBe(2);
    expect(el.textContent).toContain('Permisos del rol «BILLING» actualizados');
  });

  it('quitar permisos pide confirmación y, si se cancela, no envía nada', async () => {
    await setup();
    await load();
    await click('Editar permisos');
    el.querySelectorAll<HTMLInputElement>('.editor input[type=checkbox]')[0].click();
    await settle();
    await saveEditor();
    const dialog = el.querySelector('dialog')!;
    expect(dialog.textContent).toContain('invoice:read');
    [...dialog.querySelectorAll('button')].find((b) => b.textContent?.includes('Cancelar'))!.click();
    await settle();
    http.expectNone({ method: 'PUT', url: `${BASE}/roles/r1/permissions` });
  });
});
