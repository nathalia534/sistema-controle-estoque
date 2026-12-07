import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, throwError } from 'rxjs';

import { type Produto } from '../../../core/api/api.models';
import { ErroApi } from '../../../core/api/erro-api';
import { EstoqueApi } from '../../../core/api/estoque-api.service';
import { AuthService } from '../../../core/auth/auth.service';
import { ProductRegistration } from './product-registration';

describe('Cadastro de produto', () => {
  const create = vi.fn<EstoqueApi['cadastrarProduto']>();

  function render() {
    TestBed.configureTestingModule({
      imports: [ProductRegistration],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { administrador: () => true } },
        { provide: EstoqueApi, useValue: { cadastrarProduto: create } },
      ],
    });
    const fixture = TestBed.createComponent(ProductRegistration);
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    function fill(id: string, value: string): void {
      const input = page.querySelector<HTMLInputElement>('#' + id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }

    function submit(): void {
      page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
    }

    return { fixture, page, fill, submit };
  }

  beforeEach(() => {
    create.mockReset();
  });

  it('bloqueia dados inválidos e associa o erro ao campo', () => {
    const { page, fill, submit } = render();
    fill('nome', '  ');
    fill('codigo', 'T-01');
    fill('quantidade_inicial', '-1');
    fill('estoque_minimo', '2147483648');
    submit();

    expect(create).not.toHaveBeenCalled();
    expect(page.querySelector('#nome')?.getAttribute('aria-describedby')).toBe('nome-erro');
    expect(page.querySelector('#quantidade_inicial')?.getAttribute('aria-invalid')).toBe('true');
    expect(page.querySelector('#estoque_minimo-erro')?.textContent).toContain('2.147.483.647');
  });

  it('normaliza valores, bloqueia envio duplo e apresenta a confirmação', () => {
    const response = new Subject<Produto>();
    create.mockReturnValue(response);
    const { fixture, page, fill, submit } = render();
    fill('nome', '  Caderno  ');
    fill('codigo', '  T-01 ');
    fill('quantidade_inicial', ' 3 ');
    submit();
    submit();

    expect(create).toHaveBeenCalledExactlyOnceWith({
      nome: 'Caderno',
      codigo: 'T-01',
      quantidade_inicial: 3,
      estoque_minimo: 0,
    });
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    response.next({
      id_produto: 1, nome: 'Caderno', codigo: 'T-01', quantidade_atual: 3,
      estoque_minimo: 0, estoque_baixo: false, ativo: true,
    });
    response.complete();
    fixture.detectChanges();

    expect(page.querySelector('[role="status"]')?.textContent).toContain('Produto cadastrado com sucesso.');
    expect(page.querySelector('h2')?.textContent).toBe('Caderno');
  });

  it('informa um código duplicado sem perder os dados digitados', () => {
    create.mockReturnValue(throwError(() => new ErroApi('Já existe um produto com esse código.', 409)));
    const { page, fill, submit } = render();
    fill('nome', 'Caderno');
    fill('codigo', 'T-01');
    submit();

    expect(page.querySelector('[role="alert"]')?.textContent).toBe('Já existe um produto com esse código.');
    expect(page.querySelector<HTMLInputElement>('#codigo')?.value).toBe('T-01');
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
  });
});
