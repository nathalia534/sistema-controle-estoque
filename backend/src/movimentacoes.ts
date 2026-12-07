import type { Pool } from "pg";
import { inteiroMaximoPostgres, inteiroNaoNegativo } from "./validacao.js";

type TipoMovimentacao = "ENTRADA" | "SAIDA";

type CodigoErroMovimentacao =
  | "DADOS_INVALIDOS"
  | "RESPONSAVEL_INVALIDO"
  | "PRODUTO_NAO_ENCONTRADO"
  | "ESTOQUE_INSUFICIENTE"
  | "LIMITE_DE_ESTOQUE";

export class ErroMovimentacao extends Error {
  constructor(readonly codigo: CodigoErroMovimentacao, mensagem: string) {
    super(mensagem);
    this.name = "ErroMovimentacao";
  }
}

export interface UsuarioAutenticado {
  readonly id_usuario: number;
}

interface ProdutoMovimentado {
  id_produto: number;
  nome: string;
  codigo: string;
}

interface ConfirmacaoMovimentacao {
  produto: ProdutoMovimentado;
  tipo: TipoMovimentacao;
  quantidade: number;
  estoque_anterior: number;
  estoque_atualizado: number;
}

// O chamador deve obter o responsável de um contexto autenticado.
export async function registrarMovimentacao(
  banco: Pool,
  dados: unknown,
  responsavel: UsuarioAutenticado
): Promise<ConfirmacaoMovimentacao> {
  if (typeof dados !== "object" || dados === null || Array.isArray(dados)) {
    throw new ErroMovimentacao("DADOS_INVALIDOS", "Informe os dados da movimentação.");
  }

  const { id_produto, tipo, quantidade } = dados as Record<string, unknown>;
  if (!inteiroNaoNegativo(id_produto) || id_produto === 0) {
    throw new ErroMovimentacao("DADOS_INVALIDOS", "Informe um identificador de produto válido.");
  }
  if (tipo !== "ENTRADA" && tipo !== "SAIDA") {
    throw new ErroMovimentacao("DADOS_INVALIDOS", "O tipo da movimentação deve ser ENTRADA ou SAIDA.");
  }
  if (!inteiroNaoNegativo(quantidade) || quantidade === 0) {
    throw new ErroMovimentacao(
      "DADOS_INVALIDOS",
      `Informe uma quantidade inteira positiva de até ${inteiroMaximoPostgres}.`
    );
  }

  const idUsuario = responsavel?.id_usuario;
  if (!inteiroNaoNegativo(idUsuario) || idUsuario === 0) {
    throw new ErroMovimentacao("RESPONSAVEL_INVALIDO", "A movimentação exige um usuário responsável válido.");
  }

  const cliente = await banco.connect();
  let descartarCliente = false;

  try {
    await cliente.query("BEGIN ISOLATION LEVEL READ COMMITTED");

    const usuario = await cliente.query(`
      SELECT 1 FROM usuarios
      WHERE id_usuario = $1 AND ativo
      FOR SHARE
    `, [idUsuario]);
    if (usuario.rows.length === 0) {
      throw new ErroMovimentacao("RESPONSAVEL_INVALIDO", "A movimentação exige um usuário responsável ativo.");
    }

    const { rows } = await cliente.query<ProdutoMovimentado & { quantidade_atual: number }>(`
      SELECT id_produto, nome, codigo, quantidade_atual
      FROM produtos
      WHERE id_produto = $1
      FOR UPDATE
    `, [id_produto]);
    const [registro] = rows;
    if (!registro) {
      throw new ErroMovimentacao("PRODUTO_NAO_ENCONTRADO", "Produto não encontrado.");
    }

    const { quantidade_atual: estoqueAnterior, ...produto } = registro;
    const estoqueAtualizado = tipo === "ENTRADA"
      ? estoqueAnterior + quantidade
      : estoqueAnterior - quantidade;

    if (estoqueAtualizado < 0) {
      throw new ErroMovimentacao("ESTOQUE_INSUFICIENTE", "Quantidade solicitada superior ao estoque disponível.");
    }
    if (estoqueAtualizado > inteiroMaximoPostgres) {
      throw new ErroMovimentacao("LIMITE_DE_ESTOQUE", "A entrada excede o limite de estoque do produto.");
    }

    await cliente.query(`
      UPDATE produtos SET quantidade_atual = $1 WHERE id_produto = $2
    `, [estoqueAtualizado, id_produto]);
    await cliente.query(`
      INSERT INTO movimentacoes_estoque (id_produto, id_usuario, tipo, quantidade)
      VALUES ($1, $2, $3, $4)
    `, [id_produto, idUsuario, tipo, quantidade]);
    await cliente.query("COMMIT");

    return {
      produto,
      tipo,
      quantidade,
      estoque_anterior: estoqueAnterior,
      estoque_atualizado: estoqueAtualizado
    };
  } catch (erro) {
    try {
      await cliente.query("ROLLBACK");
    } catch {
      descartarCliente = true;
    }
    throw erro;
  } finally {
    cliente.release(descartarCliente);
  }
}
