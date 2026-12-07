import { HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';

import { AuthService } from '../auth/auth.service';
import type {
  ConfirmacaoMovimentacao,
  ConsultaProdutos,
  DadosMovimentacao,
  NovoProduto,
  Produto,
} from './api.models';

@Injectable({ providedIn: 'root' })
export class EstoqueApi {
  private readonly auth = inject(AuthService);

  listarProdutos(filtros: ConsultaProdutos = {}) {
    let parametros = new HttpParams();
    const busca = filtros.busca?.trim();
    if (busca) {
      parametros = parametros.set('busca', busca);
    }
    if (filtros.estoqueBaixo !== undefined) {
      parametros = parametros.set('estoque_baixo', filtros.estoqueBaixo);
    }

    return this.auth.requisitarAutenticado<Produto[]>('GET', 'produtos', { parametros });
  }

  cadastrarProduto(produto: NovoProduto) {
    return this.auth.requisitarAutenticado<Produto>('POST', 'produtos', { corpo: produto });
  }

  movimentar(dados: DadosMovimentacao) {
    return this.auth.requisitarAutenticado<ConfirmacaoMovimentacao>('POST', 'movimentacoes', {
      corpo: dados,
    });
  }
}
