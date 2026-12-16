import { Component, ElementRef, input, viewChild } from '@angular/core';

let nextId = 0;

/** Diálogo de confirmación accesible sobre `<dialog>`. Uso: `await dialog.open()` → `true` si confirma. */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog [attr.aria-labelledby]="id + '-title'" (cancel)="finish(false)">
      <h2 [id]="id + '-title'">{{ title() }}</h2>
      <p>{{ message() }}</p>
      <div class="actions">
        <button type="button" (click)="finish(false)">Cancelar</button>
        <button type="button" class="danger" (click)="finish(true)">{{ confirmLabel() }}</button>
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      max-width: 28rem;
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
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.5rem;
    }
  `,
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input('Confirmar');

  protected readonly id = `confirm-dialog-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  #resolve: ((confirmed: boolean) => void) | undefined;

  open(): Promise<boolean> {
    return new Promise((resolve) => {
      this.#resolve = resolve;
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  protected finish(confirmed: boolean): void {
    const dialog = this.dialog().nativeElement;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    this.#resolve?.(confirmed);
    this.#resolve = undefined;
  }
}
