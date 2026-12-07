import { Router } from "express";
import type { Pool } from "pg";
import { receberJson } from "./http.js";
import { ErroMovimentacao, registrarMovimentacao } from "./movimentacoes.js";

const statusPorCodigo: Record<ErroMovimentacao["codigo"], number> = {
  DADOS_INVALIDOS: 400,
  RESPONSAVEL_INVALIDO: 403,
  PRODUTO_NAO_ENCONTRADO: 404,
  ESTOQUE_INSUFICIENTE: 409,
  LIMITE_DE_ESTOQUE: 409
};

export function criarRotasMovimentacoes(banco: Pool) {
  const rotas = Router();

  rotas.post("/", ...receberJson, async (req, res) => {
    const responsavel = res.locals.usuario;
    if (!responsavel) {
      res.status(401).json({ erro: "Entre para acessar o sistema." });
      return;
    }

    try {
      const resultado = await registrarMovimentacao(banco, req.body, responsavel);
      res.status(201).json(resultado);
    } catch (erro) {
      if (!(erro instanceof ErroMovimentacao)) throw erro;
      res.status(statusPorCodigo[erro.codigo]).json({ erro: erro.message, codigo: erro.codigo });
    }
  });

  return rotas;
}
