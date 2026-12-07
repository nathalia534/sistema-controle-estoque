import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import type { Produto, TipoMovimentacao } from '../../../core/api/api.models';
import { ErroApi, mensagemErro } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';

type Consulta =
  | { estado: 'carregando' }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronta'; produtos: Produto[] };

const limiteQuantidade = 2_147_483_647;
const formatoQuantidade = /^\s*[0-9]+\s*$/;

@Component({
  selector: 'app-stock-movement',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './stock-movement.html',
  styleUrl: './stock-movement.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockMovement {
  private readonly api = inject(EstoqueApi);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly idInicial = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('produto'));
  private readonly campoProduto = viewChild<ElementRef<HTMLSelectElement>>('campoProduto');
  private readonly campoQuantidade = viewChild<ElementRef<HTMLInputElement>>('campoQuantidade');

  protected readonly consulta = signal<Consulta>({ estado: 'carregando' });
  protected readonly enviando = signal(false);
  protected readonly erroEnvio = signal<string | null>(null);
  protected readonly busca = new FormControl('', { nonNullable: true });
  protected readonly form = new FormGroup({
    id_produto: new FormControl<number | null>(
      Number.isSafeInteger(this.idInicial) && this.idInicial > 0 ? this.idInicial : null,
      Validators.required,
    ),
    tipo: new FormControl<TipoMovimentacao>('ENTRADA', { nonNullable: true }),
    quantidade: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(formatoQuantidade),
        Validators.min(1),
        Validators.max(limiteQuantidade),
      ],
    }),
  });

  private readonly termo = toSignal(this.busca.valueChanges, { initialValue: this.busca.value });
  private readonly idProduto = toSignal(this.form.controls.id_produto.valueChanges, {
    initialValue: this.form.controls.id_produto.value,
  });
  private readonly tipo = toSignal(this.form.controls.tipo.valueChanges, {
    initialValue: this.form.controls.tipo.value,
  });
  private readonly quantidade = toSignal(this.form.controls.quantidade.valueChanges, {
    initialValue: this.form.controls.quantidade.value,
  });

  protected readonly produtos = computed(() => {
    const consulta = this.consulta();
    return consulta.estado === 'pronta' ? consulta.produtos : [];
  });
  protected readonly produto = computed(() =>
    this.produtos().find((produto) => produto.id_produto === this.idProduto()),
  );
  protected readonly produtosFiltrados = computed(() => {
    const termo = this.termo().trim().toLocaleLowerCase('pt-BR');
    const idProduto = this.idProduto();
    return this.produtos().filter((produto) =>
      produto.id_produto === idProduto ||
      produto.nome.toLocaleLowerCase('pt-BR').includes(termo) ||
      produto.codigo.toLocaleLowerCase('pt-BR').includes(termo),
    );
  });
  protected readonly excedeSaldo = computed(() => {
    const produto = this.produto();
    const textoQuantidade = this.quantidade();
    const quantidade = Number(textoQuantidade);
    return this.tipo() === 'SAIDA' && produto !== undefined &&
      formatoQuantidade.test(textoQuantidade) && quantidade <= limiteQuantidade &&
      quantidade > produto.quantidade_atual;
  });

  constructor() {
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.erroEnvio.set(null));
    this.carregarProdutos();
  }

  protected get produtoInvalido(): boolean {
    return this.form.controls.id_produto.touched && !this.produto();
  }

  protected get quantidadeInvalida(): boolean {
    const quantidade = this.form.controls.quantidade;
    return quantidade.touched && quantidade.invalid;
  }

  protected carregarProdutos(): void {
    this.consulta.set({ estado: 'carregando' });
    this.api.listarProdutos()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (produtos) => {
          const idProduto = this.form.controls.id_produto;
          if (idProduto.value !== null && !produtos.some((produto) => produto.id_produto === idProduto.value)) {
            idProduto.reset();
          }
          this.consulta.set({ estado: 'pronta', produtos });
        },
        error: (erro: unknown) => this.consulta.set({
          estado: 'erro',
          mensagem: mensagemErro(erro, 'Não foi possível consultar os produtos.'),
        }),
      });
  }

  protected confirmar(): void {
    if (this.enviando() || this.consulta().estado !== 'pronta') return;
    this.erroEnvio.set(null);
    this.form.markAllAsTouched();

    const produto = this.produto();
    if (!produto) {
      this.campoProduto()?.nativeElement.focus();
      return;
    }
    if (this.form.invalid || this.excedeSaldo()) {
      this.campoQuantidade()?.nativeElement.focus();
      return;
    }

    const { tipo, quantidade } = this.form.getRawValue();
    this.enviando.set(true);
    this.api.movimentar({
      id_produto: produto.id_produto,
      tipo,
      quantidade: Number(quantidade),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (confirmacao) => {
        void this.router.navigate(['/estoque/movimentacao/resultado'], {
          replaceUrl: true,
          info: confirmacao,
        });
      },
      error: (erro: unknown) => {
        this.enviando.set(false);
        this.tratarErroEnvio(erro);
      },
    });
  }

  private tratarErroEnvio(erro: unknown): void {
    const mensagem = mensagemErro(erro, 'Não foi possível confirmar a movimentação.');
    if (erro instanceof ErroApi && erro.codigo === 'ESTOQUE_INSUFICIENTE') {
      this.erroEnvio.set('Estoque insuficiente para esta saída. Ajuste a quantidade conforme o saldo disponível.');
      this.carregarProdutos();
      return;
    }
    if (
      erro instanceof ErroApi &&
      (erro.status === 0 || erro.status >= 500 || (erro.status >= 200 && erro.status < 300))
    ) {
      this.erroEnvio.set(`${mensagem} Confira o saldo no estoque antes de tentar novamente.`);
      return;
    }
    this.erroEnvio.set(mensagem);
  }
}
