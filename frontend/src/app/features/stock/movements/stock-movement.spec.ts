import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';

import type { ConfirmacaoMovimentacao, Produto } from '../../../core/api/api.models';
import { ErroApi } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';
import { MovementResult } from './movement-result';
import { StockMovement } from './stock-movement';

const produto: Produto = {
  id_produto: 14,
  nome: 'Caderno',
  codigo: 'CAD-14',
  quantidade_atual: 5,
  estoque_minimo: 3,
  estoque_baixo: false,
  ativo: true,
};
const confirmacao: ConfirmacaoMovimentacao = {
  produto,
  tipo: 'SAIDA',
  quantidade: 2,
  estoque_anterior: 5,
  estoque_atualizado: 3,
};

describe('Registro de movimentações', () => {
  const listarProdutos = vi.fn<EstoqueApi['listarProdutos']>();
  const movimentar = vi.fn<EstoqueApi['movimentar']>();
  let harness: RouterTestingHarness;

  beforeEach(() => {
    listarProdutos.mockReset().mockReturnValue(of([produto]));
    movimentar.mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'estoque/movimentacao', component: StockMovement },
          { path: 'estoque/movimentacao/resultado', component: MovementResult },
        ]),
        { provide: EstoqueApi, useValue: { listarProdutos, movimentar } },
      ],
    });
  });

  async function abrirMovimentacao(): Promise<void> {
    harness = await RouterTestingHarness.create('/estoque/movimentacao?produto=14');
  }

  function campo<E extends HTMLElement>(seletor: string): E {
    const elemento = harness.routeNativeElement?.querySelector<E>(seletor);
    if (!elemento) throw new Error(`Elemento ausente no teste: ${seletor}`);
    return elemento;
  }

  function preencherQuantidade(quantidade: string): void {
    const entrada = campo<HTMLInputElement>('#movimento-quantidade');
    entrada.value = quantidade;
    entrada.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function escolherSaida(): void {
    campo<HTMLInputElement>('input[value="SAIDA"]').click();
  }

  function confirmar(): void {
    campo<HTMLButtonElement>('button[type="submit"]').click();
    harness.detectChanges();
  }

  it('seleciona o produto da rota e exibe a quantidade disponível', async () => {
    await abrirMovimentacao();

    const seletor = campo<HTMLSelectElement>('#movimento-produto');
    expect(seletor.selectedOptions[0].textContent).toContain('Caderno');
    expect(campo('.saldo').textContent).toMatch(/Quantidade disponível\s+5/);
  });

  it('rejeita quantidade fracionária antes de consultar a API', async () => {
    await abrirMovimentacao();
    preencherQuantidade('1,5');
    confirmar();

    expect(campo('[role="alert"]').textContent).toContain('Informe uma quantidade inteira');
    expect(campo('#movimento-quantidade').getAttribute('aria-invalid')).toBe('true');
    expect(movimentar).not.toHaveBeenCalled();
  });

  it('permite consultar os produtos novamente após uma falha de conexão', async () => {
    listarProdutos.mockReturnValueOnce(
      throwError(() => new ErroApi('Não foi possível conectar à API.', 0)),
    );
    await abrirMovimentacao();

    expect(campo('[role="alert"]').textContent).toBe('Não foi possível conectar à API.');
    expect(campo<HTMLButtonElement>('button[type="submit"]').disabled).toBe(true);

    campo<HTMLButtonElement>('button[type="button"]').click();
    harness.detectChanges();

    expect(campo('.saldo').textContent).toMatch(/Quantidade disponível\s+5/);
    expect(listarProdutos).toHaveBeenCalledTimes(2);
  });

  it('bloqueia uma saída superior ao saldo consultado', async () => {
    await abrirMovimentacao();
    escolherSaida();
    preencherQuantidade('6');
    confirmar();

    expect(campo('[role="alert"]').textContent).toContain('Estoque insuficiente');
    expect(movimentar).not.toHaveBeenCalled();
  });

  it('atualiza o saldo quando a API rejeita uma saída por mudança concorrente', async () => {
    listarProdutos
      .mockReturnValueOnce(of([produto]))
      .mockReturnValueOnce(of([{ ...produto, quantidade_atual: 1 }]));
    movimentar.mockReturnValueOnce(
      throwError(() => new ErroApi('Saldo insuficiente.', 409, 'ESTOQUE_INSUFICIENTE')),
    );
    await abrirMovimentacao();
    escolherSaida();
    preencherQuantidade('2');
    confirmar();

    expect(movimentar).toHaveBeenCalledWith({ id_produto: 14, tipo: 'SAIDA', quantidade: 2 });
    expect(listarProdutos).toHaveBeenCalledTimes(2);
    expect(campo('.saldo').textContent).toMatch(/Quantidade disponível\s+1/);
    expect(harness.routeNativeElement?.textContent).toContain('Estoque insuficiente');
  });

  it('envia a entrada uma única vez enquanto a API está pendente', async () => {
    const resposta = new Subject<ConfirmacaoMovimentacao>();
    movimentar.mockReturnValueOnce(resposta);
    await abrirMovimentacao();
    preencherQuantidade('3');
    confirmar();
    confirmar();

    expect(campo<HTMLButtonElement>('button[type="submit"]').disabled).toBe(true);
    expect(movimentar).toHaveBeenCalledExactlyOnceWith({
      id_produto: 14,
      tipo: 'ENTRADA',
      quantidade: 3,
    });
  });

  it('orienta a consultar o saldo se não puder confirmar o resultado do envio', async () => {
    movimentar.mockReturnValueOnce(
      throwError(() => new ErroApi('Não foi possível conectar à API.', 0)),
    );
    await abrirMovimentacao();
    preencherQuantidade('3');
    confirmar();

    expect(campo('[role="alert"]').textContent).toContain('Confira o saldo no estoque');
    expect(movimentar).toHaveBeenCalledTimes(1);
  });

  it('mostra o saldo anterior e atualizado devolvidos pelo servidor', async () => {
    listarProdutos.mockReturnValueOnce(of([produto])).mockReturnValueOnce(
      of([{ ...produto, estoque_baixo: true, quantidade_atual: 3 }]),
    );
    movimentar.mockReturnValueOnce(of(confirmacao));
    await abrirMovimentacao();
    escolherSaida();
    preencherQuantidade('2');
    confirmar();
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(campo('h1').textContent).toBe('Resultado da movimentação');
    expect(campo('[role="status"]').textContent).toBe('Movimentação registrada com sucesso.');
    expect(campo('dl').textContent).toMatch(/Estoque anterior\s*5\s*Estoque atualizado\s*3/);
    expect(campo('.stock-warning').textContent).toBe('Estoque baixo');
    expect(listarProdutos).toHaveBeenLastCalledWith({ estoqueBaixo: true });
  });

  it('trata a abertura direta do resultado sem consultar alertas', async () => {
    harness = await RouterTestingHarness.create('/estoque/movimentacao/resultado');

    expect(harness.routeNativeElement?.textContent).toContain('Nenhuma movimentação foi confirmada');
    expect(listarProdutos).not.toHaveBeenCalled();
  });
});
