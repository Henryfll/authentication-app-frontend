import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';

bootstrapApplication(App, appConfig).catch((err: unknown) => {
  console.error(err);
  const message = err instanceof Error ? err.message : 'Error desconocido.';
  const root = document.querySelector('app-root') ?? document.body;
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = `No se pudo iniciar la aplicación. ${message}`; // textContent: nunca HTML (SEC-03)
  root.replaceChildren(p);
});
