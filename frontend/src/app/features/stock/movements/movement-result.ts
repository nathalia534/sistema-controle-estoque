import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import type { ConfirmacaoMovimentacao, Produto } from '../../../core/api/api.models';
import { mensagemErro } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';

type Alertas =
  | { estado: 'carregando' }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronto'; produtos: Produto[] };

@Component({
  selector: 'app-movement-result',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './movement-result.html',
  styleUrl: './movement-result.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MovementResult {
  private readonly api = inject(EstoqueApi);
  private readonly destroyRef = inject(DestroyRef);

  // A confirmação pertence à navegação iniciada após o POST e não é gravada no histórico.
  protected readonly confirmacao = inject(Router).currentNavigation()?.extras.info as
    | ConfirmacaoMovimentacao
    | undefined;
  protected readonly alertas = signal<Alertas>({ estado: 'carregando' });

  constructor() {
    if (this.confirmacao) this.carregarAlertas();
  }

  protected carregarAlertas(): void {
    this.alertas.set({ estado: 'carregando' });
    this.api.listarProdutos({ estoqueBaixo: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (produtos) => this.alertas.set({ estado: 'pronto', produtos }),
        error: (erro: unknown) => this.alertas.set({
          estado: 'erro',
          mensagem: mensagemErro(erro, 'Não foi possível consultar os alertas de estoque.'),
        }),
      });
  }
}
