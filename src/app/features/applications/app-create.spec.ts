import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { problem } from '../../core/auth/auth-testing';
import { AppConfigService } from '../../core/config/app-config';
import { settle } from '../../testing';
import { AppCreate } from './app-create';

const URL = 'http://api/api/v1/admin/applications';

describe('AppCreate', () => {
  let fixture: ComponentFixture<AppCreate>;
  let http: HttpTestingController;
  let el: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;

  const set = (id: string, value: string) => {
    const field = el.querySelector<HTMLInputElement>(`#${id}`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await settle();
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
    fixture = TestBed.createComponent(AppCreate);
    el = fixture.nativeElement as HTMLElement;
    await settle();
  });

  afterEach(() => http.verify());

  it('avisa de que el código no se podrá cambiar', () => {
    expect(el.textContent).toContain('no se podrá cambiar después');
  });

  it.each(['ab', 'Mi_App', '1app', 'app-'])('rechaza el código %s sin enviar', async (code) => {
    set('code', code);
    set('name', 'Nombre');
    await submit();
    http.expectNone(URL);
    expect(el.querySelector('#code-error')?.textContent).toContain('no cumple las reglas');
  });

  it('crea la aplicación enviando el código en minúsculas y va a su detalle', async () => {
    set('code', ' Mi-App ');
    set('name', ' Mi aplicación ');
    await submit();
    const req = http.expectOne(URL);
    expect(req.request.body).toEqual({ code: 'mi-app', name: 'Mi aplicación' });
    req.flush({ id: 'new-id' }, { status: 201, statusText: 'Created' });
    await settle();
    expect(navigate).toHaveBeenCalledWith(['/aplicaciones', 'new-id']);
  });

  it('APPLICATION_CODE_ALREADY_EXISTS se muestra en el campo del código', async () => {
    set('code', 'facturas');
    set('name', 'Facturas');
    await submit();
    const { status, body } = problem(409, 'APPLICATION_CODE_ALREADY_EXISTS');
    http.expectOne(URL).flush(body, { status, statusText: 'Conflict' });
    await settle();
    expect(el.querySelector('#code-error')?.textContent).toContain('Ese código ya existe');
    expect(navigate).not.toHaveBeenCalled();
  });
});
