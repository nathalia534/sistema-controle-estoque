import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { App } from './app';
import { routes } from './app.routes';

describe('Aplicação de estoque', () => {
  const storageKey = 'estoque.aparencia';

  beforeEach(() => {
    localStorage.removeItem(storageKey);
    TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideRouter(routes)],
    });
  });

  afterEach(() => {
    localStorage.removeItem(storageKey);
  });

  function renderApp(): ComponentFixture<App> {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    return fixture;
  }

  it('redireciona rotas protegidas para o login quando a sessão está ausente', async () => {
    const fixture = renderApp();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/estoque/produtos/novo');
    await fixture.whenStable();

    const page: HTMLElement = fixture.nativeElement;
    expect(router.url).toBe('/login');
    expect(page.querySelector('main h1')).not.toBeNull();
    expect(page.querySelector('input[autocomplete="current-password"]')).not.toBeNull();
  });

  it('aplica o alto contraste pelo cabeçalho e grava a preferência', async () => {
    const fixture = renderApp();
    const page: HTMLElement = fixture.nativeElement;
    const toggle = page.querySelector<HTMLButtonElement>('header button[aria-pressed]')!;

    expect(page.getAttribute('data-theme')).toBe('default');
    expect(toggle.getAttribute('aria-label')).toBe('Alto contraste');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    toggle.click();
    await fixture.whenStable();

    expect(page.getAttribute('data-theme')).toBe('contrast');
    expect(toggle.getAttribute('aria-label')).toBe('Alto contraste');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(localStorage.getItem(storageKey)).toBe('contrast');

    toggle.click();
    await fixture.whenStable();

    expect(page.getAttribute('data-theme')).toBe('default');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem(storageKey)).toBe('default');
  });

  it('restaura o tema gravado ao inicializar a aplicação', () => {
    localStorage.setItem(storageKey, 'contrast');
    const page: HTMLElement = renderApp().nativeElement;

    expect(page.getAttribute('data-theme')).toBe('contrast');
    expect(page.querySelector('header button[aria-pressed]')?.getAttribute('aria-pressed')).toBe('true');
  });
});
