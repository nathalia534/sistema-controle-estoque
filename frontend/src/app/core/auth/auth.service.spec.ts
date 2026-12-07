import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { API_BASE_URL } from '../api/api-client';
import type { Usuario } from '../api/api.models';
import { EstoqueApi } from '../api/estoque-api.service';
import { adminGuard, authGuard, guestGuard } from './auth.guards';
import { AuthService } from './auth.service';

describe('Sessão e permissões de estoque', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: API_BASE_URL, useValue: '/api' },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function autenticar(perfil: Usuario['perfil'], token = 'sessao-de-teste') {
    const sessao = firstValueFrom(auth.entrar(' conta-teste ', 'senha de teste'));
    const requisicao = http.expectOne({ method: 'POST', url: '/api/auth/login' });
    expect(requisicao.request.headers.has('Authorization')).toBe(false);
    expect(requisicao.request.body).toEqual({ login: 'conta-teste', senha: 'senha de teste' });
    requisicao.flush({
      token,
      usuario: { id_usuario: 1, login: 'conta-teste', nome: 'Conta de teste', perfil },
    });
    return sessao;
  }

  it('protege as rotas e permite cadastro apenas ao administrador', async () => {
    expect(TestBed.runInInjectionContext(authGuard)).toHaveProperty('root.children.primary.segments.0.path', 'login');
    expect(TestBed.runInInjectionContext(adminGuard)).toHaveProperty('root.children.primary.segments.0.path', 'login');
    expect(TestBed.runInInjectionContext(guestGuard)).toBe(true);

    await autenticar('FUNCIONARIO');

    expect(TestBed.runInInjectionContext(authGuard)).toBe(true);
    expect(TestBed.runInInjectionContext(adminGuard).toString()).toBe('/');
    expect(TestBed.runInInjectionContext(guestGuard).toString()).toBe('/');

    await autenticar('ADMIN');

    expect(auth.administrador()).toBe(true);
    expect(TestBed.runInInjectionContext(adminGuard)).toBe(true);
  });

  it('envia o token, preserva os filtros e redireciona quando a sessão expira', async () => {
    await autenticar('FUNCIONARIO');
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const consulta = firstValueFrom(TestBed.inject(EstoqueApi).listarProdutos({
      busca: '  código A&B  ',
      estoqueBaixo: true,
    }));
    const requisicao = http.expectOne((item) => item.method === 'GET' && item.url === '/api/produtos');
    expect(requisicao.request.headers.get('Authorization')).toBe('Bearer sessao-de-teste');
    expect(requisicao.request.params.get('busca')).toBe('código A&B');
    expect(requisicao.request.params.get('estoque_baixo')).toBe('true');
    requisicao.flush({ erro: 'Entre para acessar o sistema.' }, { status: 401, statusText: 'Unauthorized' });

    await expect(consulta).rejects.toMatchObject({ status: 401 });
    expect(auth.usuario()).toBeNull();
    expect(auth.sessaoExpirada()).toBe(true);
    expect(navegar).toHaveBeenCalledWith('/login', { replaceUrl: true });
  });

  it('encerra a sessão local e solicita a revogação do token', async () => {
    await autenticar('ADMIN');

    const logout = firstValueFrom(auth.sair());
    expect(auth.usuario()).toBeNull();
    const requisicao = http.expectOne({ method: 'POST', url: '/api/auth/logout' });
    expect(requisicao.request.headers.get('Authorization')).toBe('Bearer sessao-de-teste');
    requisicao.flush(null, { status: 204, statusText: 'No Content' });

    await logout;
    expect(auth.administrador()).toBe(false);
  });

  it('preserva a sessão quando a resposta rejeitada pertence ao token anterior', async () => {
    await autenticar('FUNCIONARIO');
    const consulta = firstValueFrom(TestBed.inject(EstoqueApi).listarProdutos());
    const anterior = http.expectOne('/api/produtos');

    await autenticar('ADMIN', 'outra-sessao-de-teste');
    anterior.flush({ erro: 'Entre para acessar o sistema.' }, { status: 401, statusText: 'Unauthorized' });

    await expect(consulta).rejects.toMatchObject({ status: 401 });
    expect(auth.administrador()).toBe(true);
    expect(auth.sessaoExpirada()).toBe(false);
  });
});
