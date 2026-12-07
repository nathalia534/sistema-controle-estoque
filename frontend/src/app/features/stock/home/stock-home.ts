import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, catchError, map, merge, of, startWith, switchMap, timer } from 'rxjs';

import { type Produto } from '../../../core/api/api.models';
import { mensagemErro } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';
import { AuthService } from '../../../core/auth/auth.service';

type Lookup =
  | { status: 'loading' }
  | { status: 'ready'; products: Produto[]; filtered: boolean }
  | { status: 'error'; message: string };

@Component({
  selector: 'app-stock-home',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './stock-home.html',
  styleUrl: './stock-home.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StockHome {
  private readonly api = inject(EstoqueApi);
  private readonly refresh = new Subject<void>();
  protected readonly auth = inject(AuthService);

  protected readonly filters = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    onlyLowStock: new FormControl(false, { nonNullable: true }),
  });

  protected readonly lookup = toSignal(
    merge(
      this.filters.valueChanges.pipe(map(() => false)),
      this.refresh.pipe(map(() => true)),
    ).pipe(
      startWith(true),
      switchMap((immediate) => {
        const { search, onlyLowStock } = this.filters.getRawValue();
        const query = search.trim();
        const filtered = query.length > 0 || onlyLowStock;
        const wait = query && !immediate ? timer(250) : of(0);

        return wait.pipe(
          switchMap(() => this.api.listarProdutos({
            busca: query || undefined,
            estoqueBaixo: onlyLowStock || undefined,
          })),
          map((products): Lookup => ({ status: 'ready', products, filtered })),
          catchError((error: unknown) => of<Lookup>({
            status: 'error',
            message: mensagemErro(error, 'Não foi possível consultar o estoque.'),
          })),
          startWith<Lookup>({ status: 'loading' }),
        );
      }),
    ),
    { requireSync: true },
  );

  protected clearFilters(searchField: HTMLInputElement): void {
    this.filters.reset();
    searchField.focus();
  }

  protected retry(resultsHeading: HTMLElement): void {
    this.refresh.next();
    resultsHeading.focus();
  }
}
