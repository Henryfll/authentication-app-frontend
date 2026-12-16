import { Component, ElementRef, signal, viewChild } from '@angular/core';

let nextId = 0;

/**
 * Muestra un secreto de cliente una sola vez (RF-34, SEC-08). Obliga a copiarlo y a confirmarlo,
 * no se cierra con Escape y descarta el valor al cerrarse: no queda en ningún estado ni historial.
 */
@Component({
  selector: 'app-secret-dialog',
  template: `
    <dialog #dialog [attr.aria-labelledby]="id + '-title'" (cancel)="$event.preventDefault()">
      <h2 [id]="id + '-title'">Secreto del cliente</h2>
      <p>Cópialo ahora y guárdalo en un lugar seguro: <strong>no se volverá a mostrar</strong>.</p>
      <div class="row">
        <input
          #field
          readonly
          autocomplete="off"
          spellcheck="false"
          aria-label="Secreto del cliente"
          [value]="secret()"
        />
        <button type="button" (click)="copy()">{{ copied() ? 'Copiado' : 'Copiar' }}</button>
      </div>
      <label class="check">
        <input type="checkbox" [checked]="saved()" (change)="saved.set(!saved())" />
        He guardado el secreto en un lugar seguro
      </label>
      <div class="actions">
        <button type="button" class="primary" [disabled]="!saved()" (click)="close()">Cerrar</button>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      width: min(90vw, 32rem);
      border: 1px solid #d0d5dd;
      border-radius: 0.5rem;
      padding: 1.5rem;
    }
    dialog::backdrop {
      background: rgb(16 24 40 / 0.5);
    }
    h2 {
      margin-top: 0;
      font-size: 1.125rem;
    }
    .row {
      display: flex;
      gap: 0.5rem;
    }
    .row input {
      flex: 1;
      min-width: 0;
      font-family: ui-monospace, monospace;
    }
    .check {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 1rem 0;
      font-weight: 400;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class SecretDialog {
  protected readonly id = `secret-dialog-${nextId++}`;
  protected readonly secret = signal('');
  protected readonly saved = signal(false);
  protected readonly copied = signal(false);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');
  #resolve: (() => void) | undefined;

  /** Se resuelve cuando el usuario confirma que lo ha guardado. */
  show(secret: string): Promise<void> {
    this.secret.set(secret);
    this.saved.set(false);
    this.copied.set(false);
    return new Promise((resolve) => {
      this.#resolve = resolve;
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.secret());
    } catch {
      // Sin permiso del portapapeles: se selecciona para copiar a mano.
      const input = this.field().nativeElement;
      input.focus();
      input.select();
    }
    this.copied.set(true);
  }

  protected close(): void {
    const dialog = this.dialog().nativeElement;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    this.secret.set('');
    this.saved.set(false);
    this.#resolve?.();
    this.#resolve = undefined;
  }
}
