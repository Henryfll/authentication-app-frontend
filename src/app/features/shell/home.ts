import { Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';

@Component({
  selector: 'app-home',
  template: `
    <h1>Inicio</h1>
    <p>Has iniciado sesión como {{ auth.claims()?.email }}.</p>
    <p>Roles: {{ auth.claims()?.roles?.join(', ') }}</p>
  `,
})
export class Home {
  protected readonly auth = inject(AuthService);
}
