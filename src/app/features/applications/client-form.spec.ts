import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { problem } from '../../core/auth/auth-testing';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { ClientForm } from './client-form';

const BASE = 'http://api/api/v1/admin/applications/a1';
const app = { id: 'a1', code: 'facturas', name: 'Facturas', description: null, status: 'ACTIVE', selfRegistration: false, defaultRoleId: null, createdAt: '', updatedAt: '' };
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
  createdAt: '',
  updatedAt: '',
  ...over,
});

describe('ClientForm', () => {
  let fixture: ComponentFixture<ClientForm>;
  let http: HttpTestingController;
  let el: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;

  async function setup(clientId?: string, clients: object[] = [client()]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(ClientForm);
    fixture.componentRef.setInput('appId', 'a1');
    if (clientId) fixture.componentRef.setInput('clientId', clientId);
    el = fixture.nativeElement as HTMLElement;
    await settle();
    http.expectOne(BASE).flush(app);
    await settle();
    if (clientId) {
      http.expectOne(`${BASE}/clients`).flush(clients);
      await settle();
    }
  }
  const field = (id: string) => el.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(`#${id}`)!;
  const set = async (id: string, value: string) => {
    const f = field(id);
    f.value = value;
    f.dispatchEvent(new Event(f instanceof HTMLSelectElement ? 'change' : 'input'));
    await settle();
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };

  afterEach(() => http.verify());

  describe('crear', () => {
    it('propone la entrega según la plataforma y oculta los orígenes si no es WEB', async () => {
      await setup();
      expect(field('refreshDelivery').value).toBe('COOKIE');
      expect(field('allowedOrigins')).not.toBeNull();

      await set('platform', 'MOBILE');
      expect(field('refreshDelivery').value).toBe('BODY');
      expect(el.querySelector('#allowedOrigins')).toBeNull();

      await set('platform', 'WEB');
      expect(field('refreshDelivery').value).toBe('COOKIE');
    });

    it('no pisa la entrega si el usuario ya la eligió', async () => {
      await setup();
      field('refreshDelivery').value = 'BODY';
      field('refreshDelivery').dispatchEvent(new Event('change'));
      field('refreshDelivery').dispatchEvent(new Event('input'));
      fixture.componentInstance['form'].controls.refreshDelivery.markAsDirty();
      await set('platform', 'MOBILE');
      await set('platform', 'WEB');
      expect(field('refreshDelivery').value).toBe('BODY');
    });

    it('crea un cliente WEB normalizando los orígenes y vuelve a la aplicación', async () => {
      await setup();
      await set('name', 'Facturas Web');
      await set('clientId', 'facturas-web');
      await set('allowedOrigins', 'HTTP://Localhost:4200\nhttps://facturas.example.com\nhttp://localhost:4200');
      await set('accessTtl', '600');
      await submit();

      const req = http.expectOne(`${BASE}/clients`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        name: 'Facturas Web',
        platform: 'WEB',
        refreshDelivery: 'COOKIE',
        clientId: 'facturas-web',
        allowedOrigins: ['http://localhost:4200', 'https://facturas.example.com'],
        accessTokenTtlSeconds: 600,
      });
      req.flush(client(), { status: 201, statusText: 'Created' });
      await settle();
      expect(navigate).toHaveBeenCalledWith(['/aplicaciones', 'a1']);
    });

    it('rechaza orígenes con ruta, TTL fuera de rango o sin nombre', async () => {
      await setup();
      await set('allowedOrigins', 'https://x.example.com/ruta');
      await set('accessTtl', '30');
      await set('refreshTtl', '100');
      await submit();
      http.expectNone(`${BASE}/clients`);
      expect(el.querySelector('#origins-error')?.textContent).toContain('https://x.example.com/ruta');
      expect(el.querySelector('#access-error')?.textContent).toContain('entre 60 y 3600');
      expect(el.querySelector('#refresh-error')?.textContent).toContain('entre 3600 y 7776000');
      expect(el.textContent).toContain('El nombre es obligatorio');
    });

    it('rechaza más de 20 orígenes', async () => {
      await setup();
      await set('name', 'X');
      await set('allowedOrigins', Array.from({ length: 21 }, (_, i) => `https://a${i}.example.com`).join('\n'));
      await submit();
      http.expectNone(`${BASE}/clients`);
      expect(el.querySelector('#origins-error')?.textContent).toContain('Máximo 20');
    });

    it('un cliente SERVICE muestra el secreto una sola vez y solo después vuelve a la aplicación (RF-34)', async () => {
      await setup();
      await set('name', 'Worker');
      await set('platform', 'SERVICE');
      await submit();

      const req = http.expectOne(`${BASE}/clients`);
      expect(req.request.body).toEqual({ name: 'Worker', platform: 'SERVICE', refreshDelivery: 'BODY' });
      req.flush(client({ platform: 'SERVICE', confidential: true, clientSecret: 'secreto-unico-xyz' }), { status: 201, statusText: 'Created' });
      await settle();

      expect(el.querySelector<HTMLInputElement>('app-secret-dialog input[readonly]')!.value).toBe('secreto-unico-xyz');
      expect(navigate).not.toHaveBeenCalled();

      el.querySelector<HTMLInputElement>('app-secret-dialog input[type=checkbox]')!.click();
      await settle();
      Array.from(el.querySelectorAll<HTMLButtonElement>('app-secret-dialog button')).find((b) => b.textContent?.trim() === 'Cerrar')!.click();
      await settle();
      expect(navigate).toHaveBeenCalledWith(['/aplicaciones', 'a1']);
      expect(el.innerHTML).not.toContain('secreto-unico-xyz');
    });

    it('CLIENT_ID_ALREADY_EXISTS se muestra en el campo del identificador', async () => {
      await setup();
      await set('name', 'Dup');
      await set('clientId', 'ya-existe');
      await submit();
      const { status, body } = problem(409, 'CLIENT_ID_ALREADY_EXISTS');
      http.expectOne(`${BASE}/clients`).flush(body, { status, statusText: 'Conflict' });
      await settle();
      expect(el.querySelector('#clientId-error')?.textContent).toContain('Ese código ya existe');
    });

    it('INVALID_CLIENT_CONFIGURATION se muestra como error general', async () => {
      await setup();
      await set('name', 'Mal');
      await submit();
      const { status, body } = problem(422, 'INVALID_CLIENT_CONFIGURATION');
      http.expectOne(`${BASE}/clients`).flush(body, { status, statusText: 'Unprocessable' });
      await settle();
      expect(el.querySelector('.form-error')?.textContent).toContain('no es válida');
    });
  });

  describe('editar', () => {
    it('carga el cliente de la lista y bloquea plataforma e identificador', async () => {
      await setup('c1');
      expect(el.querySelector('h1')?.textContent).toContain('Editar cliente');
      expect(field('name').value).toBe('Facturas Web');
      expect(field('clientId').value).toBe('facturas-web');
      expect(field('clientId').disabled).toBe(true);
      expect(field('platform').disabled).toBe(true);
      expect(field('allowedOrigins').value).toBe('http://localhost:4200');
    });

    it('un cliente que no existe muestra «no encontrado»', async () => {
      await setup('otro');
      expect(el.querySelector('h1')?.textContent).toContain('No encontrado');
    });

    it('sin cambios no envía nada', async () => {
      await setup('c1');
      await submit();
      expect(el.querySelector('.form-error')?.textContent).toContain('No hay cambios');
    });

    it('envía solo lo que cambia (orígenes y TTL)', async () => {
      await setup('c1');
      await set('allowedOrigins', 'http://localhost:4200\nhttps://nuevo.example.com');
      await set('accessTtl', '1200');
      await submit();
      const req = http.expectOne(`${BASE}/clients/c1`);
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({
        allowedOrigins: ['http://localhost:4200', 'https://nuevo.example.com'],
        accessTokenTtlSeconds: 1200,
      });
      req.flush(client());
      await settle();
      expect(navigate).toHaveBeenCalledWith(['/aplicaciones', 'a1']);
    });

    it('cambiar la entrega del refresh pide confirmación y avisa de las sesiones', async () => {
      await setup('c1');
      await set('refreshDelivery', 'BODY');
      await submit();
      expect(el.querySelector('dialog')?.textContent).toContain('invalida las sesiones actuales');
      Array.from(el.querySelectorAll<HTMLButtonElement>('app-confirm-dialog button')).find((b) => b.textContent?.trim() === 'Cancelar')!.click();
      await settle();
      http.expectNone(`${BASE}/clients/c1`);

      await submit();
      el.querySelector<HTMLButtonElement>('app-confirm-dialog .danger')!.click();
      await settle();
      expect(http.expectOne(`${BASE}/clients/c1`).request.body).toEqual({ refreshDelivery: 'BODY' });
    });

    it('desactivar el cliente también pide confirmación', async () => {
      await setup('c1');
      await set('status', 'INACTIVE');
      await submit();
      expect(el.querySelector('dialog')?.textContent).toContain('deja de poder iniciar sesión');
    });
  });
});
