import { HttpErrorResponse } from '@angular/common/http';
import type { components } from '../../../api/schema';

/** Cuerpo de error del backend (RFC 9457), tipado desde el contrato. */
export type Problem = components['schemas']['Problem'];
export type ProblemFieldError = components['schemas']['ProblemFieldError'];

/** Error de la API ya normalizado: `status` 0 significa que no hubo respuesta (red). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: Problem | null,
  ) {
    super(problem?.code ?? (status === 0 ? 'NETWORK_ERROR' : `HTTP_${status}`));
    this.name = 'ApiError';
  }

  /** Identificador estable del error; es lo que debe usar el código para decidir (sección 8). */
  get code(): string | null {
    return this.problem?.code ?? null;
  }

  get isNetwork(): boolean {
    return this.status === 0;
  }

  get fieldErrors(): readonly ProblemFieldError[] {
    return this.problem?.errors ?? [];
  }

  get retryAfterSeconds(): number | null {
    return this.problem?.retryAfterSeconds ?? null;
  }
}

function isProblem(body: unknown): body is Problem {
  return typeof body === 'object' && body !== null && typeof (body as { code?: unknown }).code === 'string';
}

export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof HttpErrorResponse) {
    return new ApiError(err.status, isProblem(err.error) ? err.error : null);
  }
  return new ApiError(0, null);
}

/** Código del error del backend dentro de un `HttpErrorResponse`, si lo hay. */
export function problemCode(err: unknown): string | null {
  return toApiError(err).code;
}
