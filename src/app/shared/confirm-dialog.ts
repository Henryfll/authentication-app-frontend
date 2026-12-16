import { Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';

let nextId = 0;

export interface ConfirmOptions {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel?: string;
}

/**
 * Diálogo de confirmación accesible sobre `<dialog>`.
 * Uso: `await dialog.open()` (textos fijos por `input`) o `await dialog.open({ title, message })`.
 * Devuelve `true` si el usuario confirma.
 */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog [attr.aria-labelledby]="id + '-title'" (cancel)="finish(false)">
      <h2 [id]="id + '-title'">{{ shownTitle() }}</h2>
      <p>{{ shownMessage() }}</p>
      <div class="actions">
        <button type="button" (click)="finish(false)">Cancelar</button>
        <button type="button" class="danger" (click)="finish(true)">{{ shownConfirmLabel() }}</button>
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
  readonly title = input('');
  readonly message = input('');
  readonly confirmLabel = input('Confirmar');

  protected readonly id = `confirm-dialog-${nextId++}`;
  readonly #override = signal<ConfirmOptions | null>(null);
  protected readonly shownTitle = computed(() => this.#override()?.title ?? this.title());
  protected readonly shownMessage = computed(() => this.#override()?.message ?? this.message());
  protected readonly shownConfirmLabel = computed(() => this.#override()?.confirmLabel ?? this.confirmLabel());

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  #resolve: ((confirmed: boolean) => void) | undefined;

  open(options?: ConfirmOptions): Promise<boolean> {
    this.#override.set(options ?? null);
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
