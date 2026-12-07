import { HttpClient, HttpErrorResponse, type HttpParams } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { ErroApi } from './erro-api';

declare const ESTOQUE_API_BASE_URL: string | undefined;

export const API_BASE_URL = new InjectionToken<string>('Endereço base da API', {
  providedIn: 'root',
  factory: () => typeof ESTOQUE_API_BASE_URL === 'string'
    ? ESTOQUE_API_BASE_URL
    : 'http://127.0.0.1:3000/api',
});

interface OpcoesRequisicao {
  corpo?: object;
  parametros?: HttpParams;
  token?: string;
}

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly base = inject(API_BASE_URL).replace(/\/+$/u, '');

  requisitar<T>(metodo: 'GET' | 'POST', rota: string, opcoes: OpcoesRequisicao = {}) {
    return this.http.request<T>(metodo, `${this.base}/${rota}`, {
      body: opcoes.corpo,
      params: opcoes.parametros,
      headers: opcoes.token
        ? { Accept: 'application/json', Authorization: `Bearer ${opcoes.token}` }
        : { Accept: 'application/json' },
      timeout: 15_000,
    }).pipe(
      catchError((erro: unknown) => throwError(() => traduzirErro(erro))),
    );
  }
}

function traduzirErro(erro: unknown): ErroApi {
  if (!(erro instanceof HttpErrorResponse) || erro.status === 0) {
    return new ErroApi('Não foi possível conectar à API. Verifique a conexão.', 0);
  }

  if (erro.status >= 200 && erro.status < 300) {
    return new ErroApi('A API retornou uma resposta inválida.', erro.status);
  }

  const corpo: unknown = erro.error;
  const mensagem = typeof corpo === 'object' && corpo !== null && 'erro' in corpo &&
    typeof corpo.erro === 'string' ? corpo.erro : 'A API não conseguiu concluir a solicitação.';
  const codigo = typeof corpo === 'object' && corpo !== null && 'codigo' in corpo &&
    typeof corpo.codigo === 'string' ? corpo.codigo : undefined;

  return new ErroApi(mensagem, erro.status, codigo);
}
