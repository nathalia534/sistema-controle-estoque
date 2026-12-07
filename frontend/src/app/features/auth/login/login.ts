import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  type AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  type ValidationErrors,
} from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { mensagemErro } from '../../../core/api/erro-api';
import { AuthService } from '../../../core/auth/auth.service';

function validarLogin({ value }: AbstractControl<string>): ValidationErrors | null {
  const login = value.trim();
  if (!login) return { required: true };
  return [...login].length <= 100 && !/[\0\p{Surrogate}]/u.test(login) ? null : { formato: true };
}

function validarSenha({ value }: AbstractControl<string>): ValidationErrors | null {
  if (!value) return { required: true };
  return new TextEncoder().encode(value).byteLength <= 512 && !/\p{Surrogate}/u.test(value)
    ? null
    : { formato: true };
}

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Login {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly form = new FormGroup({
    login: new FormControl('', { nonNullable: true, validators: validarLogin }),
    senha: new FormControl('', { nonNullable: true, validators: validarSenha }),
  });
  protected readonly senhaVisivel = signal(false);
  protected readonly enviando = signal(false);
  protected readonly erro = signal('');

  protected alternarSenha(): void {
    this.senhaVisivel.update((visivel) => !visivel);
  }

  protected entrar(): void {
    if (this.enviando()) return;
    this.erro.set('');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { login, senha } = this.form.getRawValue();
    this.enviando.set(true);

    this.auth.entrar(login, senha).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.enviando.set(false)),
    ).subscribe({
      next: () => void this.router.navigateByUrl('/', { replaceUrl: true }),
      error: (erro: unknown) => {
        this.erro.set(mensagemErro(erro, 'Não foi possível entrar. Tente novamente.'));
      },
    });
  }
}
