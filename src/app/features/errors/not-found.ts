import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <main class="page">
      <h1>Página no encontrada</h1>
      <p><a routerLink="/">Volver al inicio</a></p>
    </main>
  `,
  styles: `
    .page {
      max-width: 32rem;
      margin: 4rem auto;
      padding: 0 1rem;
    }
  `,
})
export class NotFound {}
