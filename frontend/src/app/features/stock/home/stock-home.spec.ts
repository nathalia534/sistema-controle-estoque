import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import { type Produto } from '../../../core/api/api.models';
import { ErroApi } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { StockHome } from './stock-home';

const product: Produto = {
  id_produto: 1,
  nome: 'Caderno',
  codigo: 'P01',
  quantidade_atual: 3,
  estoque_minimo: 3,
  estoque_baixo: true,
  ativo: true,
};

describe('Consulta de estoque', () => {
  const list = vi.fn<EstoqueApi['listarProdutos']>();

  function render(admin: boolean) {
    TestBed.configureTestingModule({
      imports: [StockHome],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { administrador: () => admin } },
        { provide: EstoqueApi, useValue: { listarProdutos: list } },
      ],
    });
    const fixture = TestBed.createComponent(StockHome);
    fixture.detectChanges();
    return { fixture, page: fixture.nativeElement as HTMLElement };
  }

  beforeEach(() => {
    list.mockReset();
  });

  it('exibe quantidades, alerta de estoque baixo e acesso de administrador ao cadastro', () => {
    list.mockReturnValue(of([product]));
    const { page } = render(true);

    expect(page.querySelector('h1')?.textContent).toBe('Controle de estoque');
    expect(page.querySelector('a[href="/estoque/produtos/novo"]')?.textContent).toContain('Cadastrar produto');
    expect(page.querySelector('tbody tr')?.textContent).toContain('Estoque baixo');
    expect(page.querySelector('thead .quantity')?.textContent).toBe('Quantidade disponível');
    expect(page.querySelector('tbody .stock-quantity')?.textContent).toBe('3');
  });

  it('consulta por nome ou código e estoque baixo, descartando resultados anteriores', async () => {
    const firstRequest = new Subject<Produto[]>();
    list.mockReturnValueOnce(firstRequest).mockReturnValue(of([product]));
    const { fixture, page } = render(false);

    expect(page.querySelector('a[href="/estoque/produtos/novo"]')).toBeNull();
    expect(page.querySelector('[role="status"]')?.textContent).toContain('Carregando');
    const search = page.querySelector<HTMLInputElement>('input[type="search"]')!;
    search.value = ' P01 ';
    search.dispatchEvent(new Event('input'));
    page.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
    firstRequest.next([{ ...product, nome: 'Resultado anterior' }]);

    await vi.waitFor(() => {
      expect(list).toHaveBeenLastCalledWith({ busca: 'P01', estoqueBaixo: true });
    });
    fixture.detectChanges();

    expect(page.textContent).toContain('Caderno');
    expect(page.textContent).not.toContain('Resultado anterior');
  });

  it('exibe erro de conexão e tenta carregar novamente', () => {
    list.mockReturnValueOnce(throwError(() => new ErroApi('Não foi possível conectar à API.', 0)))
      .mockReturnValueOnce(of([]));
    const { fixture, page } = render(false);

    expect(page.querySelector('[role="alert"]')?.textContent).toBe('Não foi possível conectar à API.');
    page.querySelector('button')!.click();
    fixture.detectChanges();

    expect(page.querySelector('[role="status"]')?.textContent).toContain('Nenhum produto cadastrado.');
    expect(list).toHaveBeenCalledTimes(2);
  });
});
