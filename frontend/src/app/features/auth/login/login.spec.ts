import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { API_BASE_URL } from '../../../core/api/api-client';
import { Login } from './login';

describe('Login', () => {
  let fixture: ComponentFixture<Login>;
  let tela: HTMLElement;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [Login],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    fixture = TestBed.createComponent(Login);
    tela = fixture.nativeElement;
    http = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  function preencher(id: string, valor: string): void {
    const campo = tela.querySelector<HTMLInputElement>(id)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('informa campos obrigatórios sem enviar uma solicitação', async () => {
    tela.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    http.expectNone('/api/auth/login');
    expect(tela.querySelector('#login-usuario')?.getAttribute('aria-invalid')).toBe('true');
    expect(tela.querySelector('#login-senha')?.getAttribute('aria-describedby')).toBe('login-senha-erro');
    expect(tela.querySelector('#login-senha-erro')?.textContent).toContain('Informe a senha.');
  });

  it('mostra e oculta a senha pelo botão do campo', async () => {
    const senha = tela.querySelector<HTMLInputElement>('#login-senha')!;
    const alternar = tela.querySelector<HTMLButtonElement>('button[aria-controls="login-senha"]')!;
    preencher('#login-senha', 'senha de teste');
    expect(senha.type).toBe('password');
    expect(alternar.getAttribute('aria-label')).toBe('Mostrar senha');

    alternar.click();
    await fixture.whenStable();
    expect(senha.type).toBe('text');
    expect(senha.value).toBe('senha de teste');
    expect(alternar.getAttribute('aria-label')).toBe('Ocultar senha');

    alternar.click();
    await fixture.whenStable();
    expect(senha.type).toBe('password');
    expect(alternar.getAttribute('aria-label')).toBe('Mostrar senha');
  });

  it('bloqueia o envio durante o login e informa falha de conexão', async () => {
    preencher('#login-usuario', 'conta-teste');
    preencher('#login-senha', 'senha de teste');
    const entrar = tela.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    entrar.click();
    await fixture.whenStable();

    expect(entrar.disabled).toBe(true);
    expect(entrar.textContent).toContain('Entrando');
    const requisicao = http.expectOne({ method: 'POST', url: '/api/auth/login' });
    requisicao.error(new ProgressEvent('error'));
    await fixture.whenStable();

    expect(tela.querySelector('[role="alert"]')?.textContent).toContain('Não foi possível conectar à API.');
    expect(entrar.disabled).toBe(false);
  });

  it('segue para o estoque quando a API autentica as credenciais', async () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    preencher('#login-usuario', 'conta-teste');
    preencher('#login-senha', 'senha de teste');
    tela.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const requisicao = http.expectOne({ method: 'POST', url: '/api/auth/login' });
    requisicao.flush({
      token: 'sessao-de-teste',
      usuario: { id_usuario: 1, login: 'conta-teste', nome: 'Conta de teste', perfil: 'FUNCIONARIO' },
    });
    await fixture.whenStable();

    expect(navegar).toHaveBeenCalledWith('/', { replaceUrl: true });
  });
});
