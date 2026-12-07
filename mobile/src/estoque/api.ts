import { Platform } from 'react-native';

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

export interface DadosProduto {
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

export class ErroApi extends Error {
  constructor(mensagem: string, readonly status: number, readonly codigo?: string) {
    super(mensagem);
    this.name = 'ErroApi';
  }
}

interface Opcoes {
  metodo?: 'GET' | 'POST';
  corpo?: object;
  token?: string;
  signal?: AbortSignal;
}

export async function chamarApi<T>(rota: string, opcoes: Opcoes = {}): Promise<T> {
  const endereco = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '')
    || (Platform.OS === 'web' ? 'http://127.0.0.1:3000' : undefined);
  if (!endereco) {
    throw new ErroApi('Configure o endereço da API para este dispositivo.', 0);
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opcoes.token) headers.Authorization = `Bearer ${opcoes.token}`;
  if (opcoes.corpo) headers['Content-Type'] = 'application/json';

  let resposta: Response;
  try {
    resposta = await fetch(`${endereco}${rota}`, {
      method: opcoes.metodo ?? 'GET',
      headers,
      body: opcoes.corpo && JSON.stringify(opcoes.corpo),
      signal: opcoes.signal,
    });
  } catch (erro) {
    if (opcoes.signal?.aborted) throw erro;
    throw new ErroApi('Não foi possível conectar à API. Verifique a conexão e tente novamente.', 0);
  }

  if (resposta.status === 204) return undefined as T;

  const dados = await resposta.json().catch(() => null) as { erro?: unknown; codigo?: unknown } | null;
  if (!resposta.ok) {
    throw new ErroApi(
      typeof dados?.erro === 'string' ? dados.erro : 'A API não conseguiu concluir a solicitação.',
      resposta.status,
      typeof dados?.codigo === 'string' ? dados.codigo : undefined,
    );
  }
  if (dados === null) throw new ErroApi('A API retornou uma resposta inválida.', resposta.status);
  return dados as T;
}
