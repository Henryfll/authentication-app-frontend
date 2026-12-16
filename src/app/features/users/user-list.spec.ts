import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { UserList } from './user-list';

const user = (n: number, status = 'ACTIVE') => ({
  id: `u${n}`,
  email: `user${n}@local.test`,
  firstName: n === 1 ? 'Ada' : null,
  lastName: null,
  status,
  emailVerified: false,
  createdAt: '2026-12-16T10:00:00Z',
  updatedAt: '2026-12-16T10:00:00Z',
});
const page = (content: unknown[], p = 0, totalPages = 1) => ({
  content,
  page: p,
  size: 20,
  totalElements: content.length,
  totalPages,
});

describe('UserList', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  const configure = (canWrite: boolean) =>
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'usuarios', component: UserList }]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        { provide: AuthService, useValue: { hasPermission: () => canWrite } },
      ],
    });
  const open = async (url = '/usuarios') => {
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, UserList);
    el = harness.routeNativeElement as HTMLElement;
  };
  const listRequest = (): TestRequest => http.expectOne((r) => r.url === 'http://api/api/v1/admin/users');
  const respond = async (body: object) => {
    listRequest().flush(body);
    await settle();
  };

  afterEach(() => http.verify());

  it('lee los filtros de la URL y los envía a la API', async () => {
    configure(true);
    await open('/usuarios?email=ada&status=LOCKED&page=2');
    const req = listRequest();
    expect(req.request.params.get('email')).toBe('ada');
    expect(req.request.params.get('status')).toBe('LOCKED');
    expect(req.request.params.get('page')).toBe('2');
    req.flush(page([user(1, 'LOCKED')], 2, 3));
    await settle();
    expect(el.querySelector<HTMLInputElement>('#filter-email')!.value).toBe('ada');
    expect(el.querySelector<HTMLSelectElement>('#filter-status')!.value).toBe('LOCKED');
    expect(el.textContent).toContain('Bloqueada');
  });

  it('ignora valores de URL no válidos', async () => {
    configure(true);
    await open('/usuarios?status=XXX&page=-4');
    const req = listRequest();
    expect(req.request.params.has('status')).toBe(false);
    expect(req.request.params.get('page')).toBe('0');
    req.flush(page([]));
  });

  it('muestra los usuarios con su nombre y estado', async () => {
    configure(true);
    await open();
    await respond(page([user(1), user(2, 'DISABLED')]));
    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('user1@local.test');
    expect(rows[0]?.textContent).toContain('Ada');
    expect(rows[1]?.textContent).toContain('—');
    expect(rows[1]?.textContent).toContain('Deshabilitada');
  });

  it('muestra el estado vacío', async () => {
    configure(true);
    await open();
    await respond(page([]));
    expect(el.textContent).toContain('No hay usuarios que coincidan');
    expect(el.querySelector('table')).toBeNull();
  });

  it('muestra el error y reintenta (RF-05)', async () => {
    configure(true);
    await open();
    const { body } = problem(500, 'INTERNAL_ERROR');
    listRequest().flush(body, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Inténtalo más tarde');
    el.querySelector<HTMLButtonElement>('[role=alert] + button')!.click();
    await respond(page([user(1)]));
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('buscar actualiza la URL y vuelve a la primera página', async () => {
    configure(true);
    await open('/usuarios?page=3');
    await respond(page([user(1)], 3, 5));

    const input = el.querySelector<HTMLInputElement>('#filter-email')!;
    input.value = '  ada  ';
    input.dispatchEvent(new Event('input'));
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();

    const req = listRequest();
    expect(req.request.params.get('email')).toBe('ada');
    expect(req.request.params.get('page')).toBe('0');
    req.flush(page([user(1)]));
    await settle();
    expect(TestBed.inject(Router).url).toBe('/usuarios?email=ada');
  });

  it('la paginación pide la página siguiente', async () => {
    configure(true);
    await open();
    await respond(page([user(1)], 0, 3));
    const next = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Siguiente')!;
    next.click();
    await settle();
    const req = listRequest();
    expect(req.request.params.get('page')).toBe('1');
    req.flush(page([user(2)], 1, 3));
  });

  it('descarta una respuesta que llega tarde de una búsqueda anterior', async () => {
    configure(true);
    await open('/usuarios?email=a');
    const first = listRequest();

    await harness.navigateByUrl('/usuarios?email=b', UserList);
    const second = listRequest();
    second.flush(page([user(2)]));
    await settle();
    first.flush(page([user(1)])); // llega la antigua después
    await settle();

    expect(el.textContent).toContain('user2@local.test');
    expect(el.textContent).not.toContain('user1@local.test');
  });

  it('solo ofrece «Crear usuario» con users:write', async () => {
    configure(false);
    await open();
    await respond(page([]));
    expect(el.textContent).not.toContain('Crear usuario');
  });
});
