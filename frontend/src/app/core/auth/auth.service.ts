import type { HttpParams } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, defer, map, of, tap, throwError } from 'rxjs';

import { ApiClient } from '../api/api-client';
import type { Sessao } from '../api/api.models';
import { ErroApi } from '../api/erro-api';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly sessao = signal<Sessao | null>(null);
  private readonly expirou = signal(false);

  readonly usuario = computed(() => this.sessao()?.usuario ?? null);
  readonly administrador = computed(() => this.usuario()?.perfil === 'ADMIN');
  readonly sessaoExpirada = this.expirou.asReadonly();

  entrar(login: string, senha: string) {
    return this.api.requisitar<Sessao>('POST', 'auth/login', { corpo: { login: login.trim(), senha } }).pipe(
      tap((sessao) => {
        this.expirou.set(false);
        this.sessao.set(sessao);
      }),
      map((sessao) => sessao.usuario),
    );
  }

  sair() {
    return defer(() => {
      const token = this.sessao()?.token;
      this.sessao.set(null);
      this.expirou.set(false);

      if (!token) return of(undefined);

      return this.api.requisitar<void>('POST', 'auth/logout', { token }).pipe(
        catchError((erro: unknown) => erro instanceof ErroApi && erro.status === 401
          ? of(undefined)
          : throwError(() => erro)),
      );
    });
  }

  requisitarAutenticado<T>(
    metodo: 'GET' | 'POST',
    rota: string,
    opcoes: { corpo?: object; parametros?: HttpParams } = {},
  ) {
    return defer(() => {
      const sessao = this.sessao();
      if (!sessao) return throwError(() => new ErroApi('Entre para acessar o sistema.', 401));

      return this.api.requisitar<T>(metodo, rota, { ...opcoes, token: sessao.token }).pipe(
        catchError((erro: unknown) => {
          if (erro instanceof ErroApi && erro.status === 401 && this.sessao() === sessao) {
            this.sessao.set(null);
            this.expirou.set(true);
            void this.router.navigateByUrl('/login', { replaceUrl: true });
          }
          return throwError(() => erro);
        }),
      );
    });
  }
}
