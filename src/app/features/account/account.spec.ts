import { ApplicationRef } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppConfigService } from '../../core/config/app-config';
import { problem } from '../../core/auth/auth-testing';
import { Account } from './account';

const ME = 'http://api/api/v1/users/me';
const PASSWORD = `${ME}/password`;

/** Deja pasar los microtasks de las promesas de la API y vuelve a pintar. */
const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve));
  await TestBed.inject(ApplicationRef).whenStable();
};

describe('Account', () => {
  let fixture: ComponentFixture<Account>;
  let http: HttpTestingController;
  let el: HTMLElement;

  const set = (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const fill = (current: string, next: string, confirm: string) => {
    set('currentPassword', current);
    set('newPassword', next);
    set('confirmPassword', confirm);
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AppConfigService, useValue: { config: { apiBaseUrl: 'http://api', clientId: 'x' } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Account);
    el = fixture.nativeElement as HTMLElement;
    await settle();
    http.expectOne(ME).flush({
      id: 'u1',
      email: 'admin@local.test',
      firstName: 'Ada',
      lastName: null,
      status: 'ACTIVE',
      emailVerified: false,
      createdAt: '2026-11-28T10:15:30Z',
    });
    await settle();
  });

  afterEach(() => http.verify());

  it('muestra los datos de la cuenta', () => {
    const text = el.textContent ?? '';
    expect(text).toContain('admin@local.test');
    expect(text).toContain('Ada');
    expect(text).toContain('Activa');
  });

  it('no envía nada si las contraseñas no coinciden', async () => {
    fill('actual-password-1', 'nueva-contraseña-larga', 'otra-distinta-larga');
    await submit();
    http.expectNone(PASSWORD);
    expect(el.textContent).toContain('Las contraseñas no coinciden.');
  });

  it('no envía una contraseña de menos de 12 caracteres', async () => {
    fill('actual-password-1', 'corta', 'corta');
    await submit();
    http.expectNone(PASSWORD);
    expect(el.textContent).toContain('entre 12 y 128 caracteres');
  });

  it('no envía una nueva igual a la actual', async () => {
    fill('misma-contraseña-1', 'misma-contraseña-1', 'misma-contraseña-1');
    await submit();
    http.expectNone(PASSWORD);
    expect(el.textContent).toContain('distinta de la actual');
  });

  it('cambia la contraseña y avisa de que se cierran las demás sesiones', async () => {
    fill('actual-password-1', 'nueva-contraseña-larga', 'nueva-contraseña-larga');
    await submit();
    const req = http.expectOne(PASSWORD);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ currentPassword: 'actual-password-1', newPassword: 'nueva-contraseña-larga' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await settle();
    expect(el.textContent).toContain('Se han cerrado tus demás sesiones');
    expect(el.querySelector<HTMLInputElement>('#newPassword')!.value).toBe('');
  });

  it('INVALID_CURRENT_PASSWORD se muestra en el campo de la contraseña actual (ERR-03)', async () => {
    fill('actual-password-1', 'nueva-contraseña-larga', 'nueva-contraseña-larga');
    await submit();
    const { status, body } = problem(400, 'INVALID_CURRENT_PASSWORD');
    http.expectOne(PASSWORD).flush(body, { status, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('#currentPassword-error')?.textContent).toContain('La contraseña actual no es correcta.');
    expect(el.querySelector('#currentPassword')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('PASSWORD_POLICY_VIOLATION muestra las reglas en el campo de la nueva contraseña', async () => {
    fill('actual-password-1', 'nueva-contraseña-larga', 'nueva-contraseña-larga');
    await submit();
    const { status, body } = problem(400, 'PASSWORD_POLICY_VIOLATION');
    http.expectOne(PASSWORD).flush(body, { status, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('#newPassword-error')?.textContent).toContain('común');
  });
});
