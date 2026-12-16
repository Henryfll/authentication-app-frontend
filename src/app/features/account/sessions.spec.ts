import { ApplicationRef } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { AppConfigService } from '../../core/config/app-config';
import { Sessions } from './sessions';

const LIST = 'http://api/api/v1/users/me/sessions';

const session = (id: string, current: boolean) => ({
  id,
  application: 'auth-admin',
  clientId: 'auth-admin-web',
  platform: 'WEB',
  deviceName: current ? 'Chrome en Windows' : 'Firefox en Linux',
  ipAddress: '10.0.0.1',
  userAgent: 'Mozilla/5.0',
  createdAt: '2026-12-16T10:00:00Z',
  lastUsedAt: '2026-12-16T11:00:00Z',
  current,
});

/** Deja pasar los microtasks de las promesas de la API y vuelve a pintar. */
const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve));
  await TestBed.inject(ApplicationRef).whenStable();
};

describe('Sessions', () => {
  let fixture: ComponentFixture<Sessions>;
  let http: HttpTestingController;
  let el: HTMLElement;
  const logoutAll = vi.fn().mockResolvedValue(undefined);

  const flush = async (items: unknown[] = [session('s1', true), session('s2', false)]) => {
    http.expectOne(LIST).flush(items);
    await settle();
  };
  const buttons = (label: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).filter((b) => b.textContent?.trim() === label);

  beforeEach(async () => {
    logoutAll.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
        { provide: AuthService, useValue: { logoutAll } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Sessions);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => http.verify());

  it('marca la sesión actual y no ofrece cerrarla', async () => {
    await flush();
    const rows = el.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain('Esta sesión');
    expect(rows[0]?.querySelector('button')).toBeNull();
    expect(rows[1]?.querySelector('button')?.textContent).toContain('Cerrar');
  });

  it('muestra el estado vacío', async () => {
    await flush([]);
    expect(el.textContent).toContain('No hay sesiones activas.');
  });

  it('muestra el error con opción de reintentar (RF-05)', async () => {
    const { status, body } = problem(500, 'INTERNAL_ERROR');
    http.expectOne(LIST).flush(body, { status, statusText: 'Server Error' });
    await settle();
    expect(Array.from(el.querySelectorAll('[role=alert]')).map((e) => e.textContent).join(' ')).toContain('Inténtalo más tarde');
    buttons('Reintentar')[0]?.click();
    await flush([]);
    expect(el.textContent).toContain('No hay sesiones activas.');
  });

  it('cierra una sesión y recarga la lista', async () => {
    await flush();
    el.querySelectorAll('tbody tr')[1]?.querySelector('button')?.click();
    const del = http.expectOne('http://api/api/v1/users/me/sessions/s2');
    expect(del.request.method).toBe('DELETE');
    del.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    await flush([session('s1', true)]);
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('SESSION_NOT_FOUND solo refresca la lista, sin error', async () => {
    await flush();
    el.querySelectorAll('tbody tr')[1]?.querySelector('button')?.click();
    const { status, body } = problem(404, 'SESSION_NOT_FOUND');
    http.expectOne('http://api/api/v1/users/me/sessions/s2').flush(body, { status, statusText: 'Not Found' });
    await settle();
    await flush([session('s1', true)]);
    expect(el.querySelector('.form-error')?.textContent?.trim()).toBe('');
  });

  it('«Cerrar todas» pide confirmación y, si se confirma, cierra sesión y va al login', async () => {
    await flush();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    buttons('Cerrar todas las sesiones')[0]?.click();
    await settle();
    expect(logoutAll).not.toHaveBeenCalled();

    buttons('Cerrar todas')[0]?.click();
    await vi.waitFor(() => expect(logoutAll).toHaveBeenCalledOnce());
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/login'));
  });

  it('si se cancela la confirmación no se cierra nada', async () => {
    await flush();
    buttons('Cerrar todas las sesiones')[0]?.click();
    await settle();
    buttons('Cancelar')[0]?.click();
    await settle();
    expect(logoutAll).not.toHaveBeenCalled();
  });
});
