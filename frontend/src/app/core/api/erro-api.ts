export class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly status: number,
    readonly codigo?: string,
  ) {
    super(mensagem);
    this.name = 'ErroApi';
  }
}

export function mensagemErro(erro: unknown, fallback: string): string {
  return erro instanceof ErroApi ? erro.message : fallback;
}
