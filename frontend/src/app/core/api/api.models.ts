export interface Usuario {
  id_usuario: number;
  nome: string;
  login: string;
  perfil: 'ADMIN' | 'FUNCIONARIO';
}

export interface Sessao {
  token: string;
  usuario: Usuario;
}

export interface Produto {
  id_produto: number;
  nome: string;
  codigo: string;
  quantidade_atual: number;
  estoque_minimo: number;
  estoque_baixo: boolean;
  ativo: boolean;
}

export interface ConsultaProdutos {
  busca?: string;
  estoqueBaixo?: boolean;
}

export interface NovoProduto {
  nome: string;
  codigo: string;
  quantidade_inicial: number;
  estoque_minimo: number;
}

export type TipoMovimentacao = 'ENTRADA' | 'SAIDA';

export interface DadosMovimentacao {
  id_produto: number;
  tipo: TipoMovimentacao;
  quantidade: number;
}

export interface ConfirmacaoMovimentacao {
  produto: Pick<Produto, 'id_produto' | 'nome' | 'codigo'>;
  tipo: TipoMovimentacao;
  quantidade: number;
  estoque_anterior: number;
  estoque_atualizado: number;
}
