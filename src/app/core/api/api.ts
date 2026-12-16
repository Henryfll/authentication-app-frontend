import { Observable, firstValueFrom } from 'rxjs';
import { toApiError } from './problem';

/** Espera la respuesta y convierte cualquier fallo en un `ApiError`. */
export async function request<T>(source: Observable<T>): Promise<T> {
  try {
    return await firstValueFrom(source);
  } catch (error) {
    throw toApiError(error);
  }
}
