import { Component, computed, input, output } from '@angular/core';

/** Paginación del servidor (PERF-02). `page` empieza en 0, como la API. */
@Component({
  selector: 'app-pager',
  template: `
    <nav class="pager" aria-label="Paginación">
      <button type="button" (click)="pageChange.emit(page() - 1)" [disabled]="page() <= 0">Anterior</button>
      <span role="status">
        Página {{ page() + 1 }} de {{ pages() }} · {{ totalElements() }}
        {{ totalElements() === 1 ? 'resultado' : 'resultados' }}
      </span>
      <button type="button" (click)="pageChange.emit(page() + 1)" [disabled]="page() + 1 >= pages()">
        Siguiente
      </button>
    </nav>
  `,
  styles: `
    .pager {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-top: 1rem;
    }
  `,
})
export class Pager {
  readonly page = input.required<number>();
  readonly totalPages = input.required<number>();
  readonly totalElements = input.required<number>();
  readonly pageChange = output<number>();

  protected readonly pages = computed(() => Math.max(this.totalPages(), 1));
}
