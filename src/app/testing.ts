import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Deja pasar los microtasks de las promesas de la API y vuelve a pintar. */
export async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await TestBed.inject(ApplicationRef).whenStable();
}
