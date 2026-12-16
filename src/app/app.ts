import { Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {
  constructor() {
    const auth = inject(AuthService);
    const router = inject(Router);
    // Sesión terminada sin que el usuario lo pida (caducada, revocada, cerrada en otra pestaña): al login (RF-03).
    effect(() => {
      if (auth.endedBy() !== null) {
        untracked(() => {
          if (!router.url.startsWith('/login')) {
            void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
          }
        });
      }
    });
  }
}
