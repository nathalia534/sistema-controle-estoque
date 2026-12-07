import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, type ValidatorFn } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { type Produto } from '../../../core/api/api.models';
import { mensagemErro } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';
import { AuthService } from '../../../core/auth/auth.service';

const MAX_QUANTITY = 2_147_483_647;

function productText(limit: number): ValidatorFn {
  return ({ value }) => {
    const normalized = typeof value === 'string' ? value.trim() : '';
    return normalized && [...normalized].length <= limit && !/[\0\p{Surrogate}]/u.test(normalized)
      ? null
      : { productText: true };
  };
}

const productQuantity: ValidatorFn = ({ value }) => {
  const normalized = typeof value === 'string' ? value.trim() : '';
  return /^[0-9]+$/.test(normalized) && Number(normalized) <= MAX_QUANTITY
    ? null
    : { productQuantity: true };
};

const QUANTITY_ERROR = 'Informe um número inteiro de 0 a 2.147.483.647.';

@Component({
  selector: 'app-product-registration',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './product-registration.html',
  styleUrl: './product-registration.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProductRegistration {
  private readonly api = inject(EstoqueApi);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('registrationForm');

  protected readonly saving = signal(false);
  protected readonly savedProduct = signal<Produto | null>(null);
  protected readonly errorMessage = signal('');

  protected readonly form = new FormGroup({
    nome: new FormControl('', { nonNullable: true, validators: [productText(150)] }),
    codigo: new FormControl('', { nonNullable: true, validators: [productText(50)] }),
    quantidade_inicial: new FormControl('0', { nonNullable: true, validators: [productQuantity] }),
    estoque_minimo: new FormControl('0', { nonNullable: true, validators: [productQuantity] }),
  });

  protected readonly fields = [
    { name: 'nome', label: 'Nome', inputMode: 'text', error: 'Informe um nome válido de até 150 caracteres.' },
    { name: 'codigo', label: 'Código', inputMode: 'text', error: 'Informe um código válido de até 50 caracteres.' },
    { name: 'quantidade_inicial', label: 'Quantidade inicial', inputMode: 'numeric', error: QUANTITY_ERROR },
    { name: 'estoque_minimo', label: 'Estoque mínimo', inputMode: 'numeric', error: QUANTITY_ERROR },
  ] as const;

  protected save(): void {
    if (!this.auth.administrador() || this.saving() || this.savedProduct()) return;

    this.errorMessage.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.formElement()?.nativeElement.querySelector<HTMLInputElement>('input.ng-invalid')?.focus();
      return;
    }

    const { nome, codigo, quantidade_inicial, estoque_minimo } = this.form.getRawValue();
    this.saving.set(true);
    this.api.cadastrarProduto({
      nome: nome.trim(),
      codigo: codigo.trim(),
      quantidade_inicial: Number(quantidade_inicial),
      estoque_minimo: Number(estoque_minimo),
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: (product) => this.savedProduct.set(product),
      error: (error: unknown) => this.errorMessage.set(
        mensagemErro(error, 'Não foi possível cadastrar o produto.'),
      ),
    });
  }
}
