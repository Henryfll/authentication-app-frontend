import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AppConfigService, ConfigError, parseConfig } from './app-config';

describe('parseConfig', () => {
  it('normaliza la URL y recorta espacios', () => {
    expect(parseConfig({ apiBaseUrl: ' https://auth.example.com/// ', clientId: ' auth-admin-web ' })).toEqual({
      apiBaseUrl: 'https://auth.example.com',
      clientId: 'auth-admin-web',
    });
  });

  it('admite una ruta relativa', () => {
    expect(parseConfig({ apiBaseUrl: '/api', clientId: 'x' }).apiBaseUrl).toBe('/api');
  });

  it.each([
    [null],
    ['texto'],
    [{ clientId: 'x' }],
    [{ apiBaseUrl: 1, clientId: 'x' }],
    [{ apiBaseUrl: '/api' }],
    [{ apiBaseUrl: '/api', clientId: '  ' }],
  ])('rechaza %j', (raw) => {
    expect(() => parseConfig(raw)).toThrow(ConfigError);
  });
});

describe('AppConfigService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('carga la configuración sin caché', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ apiBaseUrl: 'http://localhost:8080/', clientId: 'auth-admin-web' })),
    );
    vi.stubGlobal('fetch', fetchMock);
    const service = TestBed.inject(AppConfigService);
    await service.load();
    expect(service.config).toEqual({ apiBaseUrl: 'http://localhost:8080', clientId: 'auth-admin-web' });
    expect(fetchMock).toHaveBeenCalledWith('config.json', { cache: 'no-store' });
  });

  it('falla si el servidor responde con error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    await expect(TestBed.inject(AppConfigService).load()).rejects.toThrow('HTTP 404');
  });

  it('falla si el JSON no es válido', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>')));
    await expect(TestBed.inject(AppConfigService).load()).rejects.toThrow('JSON válido');
  });

  it('falla al leer la configuración antes de cargarla', () => {
    expect(() => TestBed.inject(AppConfigService).config).toThrow(ConfigError);
  });
});
