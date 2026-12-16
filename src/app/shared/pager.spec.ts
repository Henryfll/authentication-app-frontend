import { TestBed } from '@angular/core/testing';
import { Pager } from './pager';

describe('Pager', () => {
  function setup(page: number, totalPages: number, totalElements: number) {
    const fixture = TestBed.createComponent(Pager);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('totalPages', totalPages);
    fixture.componentRef.setInput('totalElements', totalElements);
    const changes: number[] = [];
    fixture.componentInstance.pageChange.subscribe((p) => changes.push(p));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const [prev, next] = Array.from(el.querySelectorAll('button'));
    return { el, prev: prev!, next: next!, changes };
  }

  it('muestra la página en base 1 y el total', () => {
    expect(setup(1, 3, 45).el.textContent).toContain('Página 2 de 3 · 45 resultados');
  });

  it('deshabilita Anterior en la primera y Siguiente en la última', () => {
    const first = setup(0, 3, 45);
    expect(first.prev.disabled).toBe(true);
    expect(first.next.disabled).toBe(false);
    const last = setup(2, 3, 45);
    expect(last.next.disabled).toBe(true);
  });

  it('emite la página pedida', () => {
    const { prev, next, changes } = setup(1, 3, 45);
    next.click();
    prev.click();
    expect(changes).toEqual([2, 0]);
  });

  it('sin resultados muestra «Página 1 de 1»', () => {
    expect(setup(0, 0, 0).el.textContent).toContain('Página 1 de 1 · 0 resultados');
  });
});
