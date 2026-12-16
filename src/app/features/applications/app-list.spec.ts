import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { AppList } from './app-list';

const app = (code: string, status = 'ACTIVE') => ({
  id: `id-${code}`,
  code,
  name: `App ${code}`,
  description: null,
  status,
  selfRegistration: false,
  defaultRoleId: null,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
});
const page = (content: unknown[], p = 0, totalPages = 1) => ({ content, page: p, size: 20, totalElements: content.length, totalPages });

describe('AppList', () => {
  let http: HttpTestingController;
  let el: HTMLElement;

  async function open(url = '/aplicaciones', canWrite = true) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'aplicaciones', component: AppList }]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        { provide: AuthService, useValue: { hasPermission: () => canWrite } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, AppList);
    el = harness.routeNativeElement as HTMLElement;
  }
  const request = () => http.expectOne((r) => r.url === 'http://api/api/v1/admin/applications');

  afterEach(() => http.verify());

  it('lista las aplicaciones y distingue la de la plataforma (RF-30)', async () => {
    await open('/aplicaciones?page=1');
    const req = request();
    expect(req.request.params.get('page')).toBe('1');
    req.flush(page([app('auth-admin'), app('facturas', 'INACTIVE')], 1, 2));
    await settle();
    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Plataforma');
    expect(rows[1]?.textContent).not.toContain('Plataforma');
    expect(rows[1]?.textContent).toContain('Inactiva');
    expect(rows[0]?.querySelector('a')?.getAttribute('href')).toBe('/aplicaciones/id-auth-admin');
  });

  it('estado vacío y error con reintento', async () => {
    await open();
    const { body } = problem(500, 'INTERNAL_ERROR');
    request().flush(body, { status: 500, statusText: 'Server Error' });
    await settle();
    expect(el.textContent).toContain('Inténtalo más tarde');
    el.querySelector<HTMLButtonElement>('[role=alert] + button')!.click();
    request().flush(page([]));
    await settle();
    expect(el.textContent).toContain('No hay aplicaciones.');
  });

  it('solo ofrece «Crear aplicación» con applications:write', async () => {
    await open('/aplicaciones', false);
    request().flush(page([]));
    await settle();
    expect(el.textContent).not.toContain('Crear aplicación');
  });
});
