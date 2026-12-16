import { Injectable } from '@angular/core';

/** Configuración en tiempo de ejecución (sección 4.2). Todo lo que contiene es público. */
export interface AppConfig {
  /** Origen de la API (por ejemplo `http://localhost:8080`) o prefijo relativo (`/auth`), sin barra final. Se le añade la ruta `/api/v1/...`; puede ser vacío si la API cuelga del mismo origen. */
  readonly apiBaseUrl: string;
  /** `client_id` público del cliente web registrado; se envía en `X-Client-Id`. */
  readonly clientId: string;
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

/** Valida el contenido de `config.json` y lo normaliza. */
export function parseConfig(raw: unknown): AppConfig {
  if (typeof raw !== 'object' || raw === null) {
    throw new ConfigError('config.json debe ser un objeto JSON.');
  }
  const { apiBaseUrl, clientId } = raw as Record<string, unknown>;
  if (typeof apiBaseUrl !== 'string') {
    throw new ConfigError('config.json: «apiBaseUrl» es obligatorio y debe ser texto.');
  }
  if (typeof clientId !== 'string' || clientId.trim() === '') {
    throw new ConfigError('config.json: «clientId» es obligatorio y no puede estar vacío.');
  }
  return {
    apiBaseUrl: apiBaseUrl.trim().replace(/\/+$/, ''),
    clientId: clientId.trim(),
  };
}

@Injectable({ providedIn: 'root' })
export class AppConfigService {
  #config?: AppConfig;

  get config(): AppConfig {
    if (!this.#config) {
      throw new ConfigError('La configuración todavía no se ha cargado.');
    }
    return this.#config;
  }

  /** Carga `config.json` sin caché (DEL-02). Se llama una vez, antes de arrancar la aplicación. */
  async load(url = 'config.json'): Promise<void> {
    let response: Response;
    try {
      response = await fetch(url, { cache: 'no-store' });
    } catch {
      throw new ConfigError('No se pudo descargar config.json.');
    }
    if (!response.ok) {
      throw new ConfigError(`No se pudo cargar config.json (HTTP ${response.status}).`);
    }
    let raw: unknown;
    try {
      raw = await response.json();
    } catch {
      throw new ConfigError('config.json no es un JSON válido.');
    }
    this.#config = parseConfig(raw);
  }
}
