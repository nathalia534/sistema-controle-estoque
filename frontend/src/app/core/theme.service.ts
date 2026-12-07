import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

export type Theme = 'default' | 'contrast';
const storageKey = 'estoque.aparencia';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly window = inject(DOCUMENT).defaultView;
  private readonly selectedTheme = signal<Theme>(this.readTheme());

  readonly current = this.selectedTheme.asReadonly();

  setTheme(theme: Theme): void {
    this.selectedTheme.set(theme);

    try {
      this.window?.localStorage.setItem(storageKey, theme);
    } catch {
      // O tema continua disponível durante esta visita se o navegador bloquear o armazenamento.
    }
  }

  private readTheme(): Theme {
    try {
      return this.window?.localStorage.getItem(storageKey) === 'contrast' ? 'contrast' : 'default';
    } catch {
      return 'default';
    }
  }
}
