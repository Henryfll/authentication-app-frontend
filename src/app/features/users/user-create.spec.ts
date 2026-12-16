import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { problem } from '../../core/auth/auth-testing';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { UserCreate } from './user-create';

const URL = 'http://api/api/v1/admin/users';

describe('UserCreate', () => {
  let fixture: ComponentFixture<UserCreate>;
  let http: HttpTestingController;
  let el: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;

  const set = (id: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const fill = () => {
    set('email', ' nuevo@local.test ');
    set('password', 'una-contraseña-larga-1');
  };

  beforeEach(async () => {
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
    fixture = TestBed.createComponent(UserCreate);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => http.verify());

  it('no envía un formulario inválido y marca los campos', async () => {
    set('email', 'no-es-correo');
    set('password', 'corta');
    await submit();
    http.expectNone(URL);
    expect(el.querySelector('#email-error')?.textContent).toContain('correo válido');
    expect(el.querySelector('#password-error')?.textContent).toContain('entre 12 y 128');
  });

  it('crea el usuario sin enviar nombres vacíos y vuelve a la lista', async () => {
    fill();
    await submit();
    const req = http.expectOne(URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ email: 'nuevo@local.test', password: 'una-contraseña-larga-1' });
    req.flush({ id: 'u9', email: 'nuevo@local.test' }, { status: 201, statusText: 'Created' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/usuarios'], { state: { created: 'nuevo@local.test' } });
  });

  it('envía nombre y apellidos si se rellenan', async () => {
    fill();
    set('firstName', ' Ada ');
    set('lastName', 'Lovelace');
    await submit();
    expect(http.expectOne(URL).request.body).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace' });
  });

  it('USER_EMAIL_ALREADY_EXISTS se muestra en el campo del correo (ERR-03)', async () => {
    fill();
    await submit();
    const { status, body } = problem(409, 'USER_EMAIL_ALREADY_EXISTS');
    http.expectOne(URL).flush(body, { status, statusText: 'Conflict' });
    await settle();
    expect(el.querySelector('#email-error')?.textContent).toContain('Ya existe un usuario con ese correo');
    expect(el.querySelector('#email')?.getAttribute('aria-invalid')).toBe('true');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('PASSWORD_POLICY_VIOLATION muestra las reglas en el campo de la contraseña', async () => {
    fill();
    await submit();
    const { status, body } = problem(400, 'PASSWORD_POLICY_VIOLATION');
    http.expectOne(URL).flush(body, { status, statusText: 'Bad Request' });
    await settle();
    expect(el.querySelector('#password-error')?.textContent).toContain('común');
  });

  it('un error de red se muestra con un mensaje general', async () => {
    fill();
    await submit();
    http.expectOne(URL).error(new ProgressEvent('error'));
    await settle();
    expect(el.querySelector('.form-error')?.textContent).toContain('No se pudo conectar');
  });

  it('«Generar» rellena una contraseña válida y la muestra para poder copiarla', async () => {
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Generar')!.click();
    await settle();
    const input = el.querySelector<HTMLInputElement>('#password')!;
    expect(input.type).toBe('text');
    expect(input.value).toHaveLength(20);
  });
});
