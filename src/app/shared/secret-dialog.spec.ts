import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { settle } from '../testing';
import { SecretDialog } from './secret-dialog';

@Component({ imports: [SecretDialog], template: '<app-secret-dialog />' })
class Host {
  readonly dialog = viewChild.required(SecretDialog);
}

describe('SecretDialog', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await settle();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, dialog: fixture.componentInstance.dialog() };
  }
  const input = (el: HTMLElement) => el.querySelector<HTMLInputElement>('input[readonly]')!;
  const closeButton = (el: HTMLElement) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === 'Cerrar')!;

  it('muestra el secreto y no deja cerrar hasta confirmar que se ha guardado', async () => {
    const { el, dialog } = await setup();
    let closed = false;
    void dialog.show('s3cr3t-valor').then(() => (closed = true));
    await settle();

    expect(input(el).value).toBe('s3cr3t-valor');
    expect(closeButton(el).disabled).toBe(true);

    el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await settle();
    expect(closeButton(el).disabled).toBe(false);
    closeButton(el).click();
    await settle();
    expect(closed).toBe(true);
  });

  it('descarta el secreto al cerrar: no queda en el DOM (SEC-08)', async () => {
    const { el, dialog } = await setup();
    void dialog.show('s3cr3t-valor');
    await settle();
    el.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    await settle();
    closeButton(el).click();
    await settle();
    expect(input(el).value).toBe('');
    expect(el.innerHTML).not.toContain('s3cr3t-valor');
  });

  it('Escape no lo cierra', async () => {
    const { el, dialog } = await setup();
    let closed = false;
    void dialog.show('x').then(() => (closed = true));
    await settle();
    const event = new Event('cancel', { cancelable: true });
    el.querySelector('dialog')!.dispatchEvent(event);
    await settle();
    expect(event.defaultPrevented).toBe(true);
    expect(closed).toBe(false);
  });

  it('copia al portapapeles', async () => {
    const { el, dialog } = await setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    void dialog.show('copiame');
    await settle();
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Copiar')!.click();
    await settle();
    expect(writeText).toHaveBeenCalledWith('copiame');
    expect(el.textContent).toContain('Copiado');
  });
});
