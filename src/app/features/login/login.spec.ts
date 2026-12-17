import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { ApiError } from '../../core/api/problem';
import { problem } from '../../core/auth/auth-testing';
import { AuthService } from '../../core/auth/auth.service';
import { settle } from '../../testing';
import { Login, safeReturnUrl } from './login';

describe('safeReturnUrl (sin redirecciones abiertas)', () => {
  it.each(['/usuarios', '/usuarios/abc?x=1', '/aplicaciones/a1/accesos?usuario=u1'])('acepta %s', (url) => {
    expect(safeReturnUrl(url)).toBe(url);
  });
  it.each([
    null,
    '',
    'https://evil.example',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'usuarios',
    '/login',
    '/login?returnUrl=/x',
  ])('rechaza %s', (url) => {
    expect(safeReturnUrl(url)).toBe('/');
  });
});

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let el: HTMLElement;
  let login: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.fn>;

  async function setup(returnUrl: string | null = null) {
    login = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login, endedBy: () => null } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => returnUrl } } } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true) as unknown as ReturnType<typeof vi.fn>;
    fixture = TestBed.createComponent(Login);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  }
  const type = async (selector: string, value: string) => {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await settle();
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
  };
  const alertText = () => el.querySelector('[role=alert]')?.textContent?.trim() ?? '';

  it('no llama a la API con el formulario vacío o con un correo mal formado, y lo anuncia por campo', async () => {
    await setup();
    await submit();
    expect(login).not.toHaveBeenCalled();
    expect(el.querySelector('#email-error')?.textContent).toContain('correo válido');
    expect(el.querySelector('#password-error')?.textContent).toContain('Introduce tu contraseña');
    expect(el.querySelector('#email')?.getAttribute('aria-invalid')).toBe('true');
    await type('#email', 'no-es-un-correo');
    await type('#password', 'x');
    await submit();
    expect(login).not.toHaveBeenCalled();
  });

  it('envía el correo sin espacios y navega a la ruta de retorno interna', async () => {
    await setup('/usuarios');
    login.mockResolvedValue(undefined);
    await type('#email', '  ana@example.test ');
    await type('#password', 'clave-larga-123');
    await submit();
    expect(login).toHaveBeenCalledWith('ana@example.test', 'clave-larga-123');
    expect(navigate).toHaveBeenCalledWith('/usuarios');
  });

  it('ignora una ruta de retorno externa', async () => {
    await setup('//evil.example');
    login.mockResolvedValue(undefined);
    await type('#email', 'ana@example.test');
    await type('#password', 'clave-larga-123');
    await submit();
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('credenciales incorrectas: mensaje genérico que no revela si el correo existe', async () => {
    await setup();
    const { status, body } = problem(401, 'AUTH_INVALID_CREDENTIALS');
    login.mockRejectedValue(new ApiError(status, body as never));
    await type('#email', 'ana@example.test');
    await type('#password', 'mala');
    await submit();
    expect(alertText()).toContain('Correo o contraseña incorrectos');
    expect(alertText()).not.toMatch(/no existe|bloquead[ao] por/i);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('un 429 bloquea el botón con una cuenta atrás', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await setup();
      const { status, body } = problem(429, 'TOO_MANY_REQUESTS', { retryAfterSeconds: 3 });
      login.mockRejectedValue(new ApiError(status, body as never));
      await type('#email', 'ana@example.test');
      await type('#password', 'x');
      await submit();
      const button = el.querySelector<HTMLButtonElement>('button[type=submit]')!;
      expect(button.disabled).toBe(true);
      expect(button.textContent).toContain('Espera 3 s');
      await vi.advanceTimersByTimeAsync(3100);
      await settle();
      expect(button.disabled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
