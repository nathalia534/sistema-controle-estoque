import { json, Router } from "express";
import type { Pool } from "pg";

interface Produto {
  id_produto: number;
  nome: string;
  codigo: string;
  quantidade_atual: number;
  estoque_minimo: number;
  ativo: boolean;
  estoque_baixo: boolean;
}

const camposProduto = `
  id_produto, nome, codigo, quantidade_atual, estoque_minimo, ativo,
  (quantidade_atual <= estoque_minimo) AS estoque_baixo
`;
const inteiroMaximoPostgres = 2_147_483_647;
const caractereInvalido = /[\0\p{Surrogate}]/u;

function normalizarTexto(valor: unknown, limite: number): string | undefined {
  if (typeof valor !== "string") {
    return undefined;
  }

  const texto = valor.trim();
  if (!texto || [...texto].length > limite || caractereInvalido.test(texto)) {
    return undefined;
  }

  return texto;
}

function quantidadeValida(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor)
    && valor >= 0 && valor <= inteiroMaximoPostgres;
}

export function criarRotasProdutos(banco: Pick<Pool, "query">) {
  const rotas = Router();

  rotas.get("/", async (req, res) => {
    const busca = req.query.busca ?? "";
    if (typeof busca !== "string" || caractereInvalido.test(busca)) {
      res.status(400).json({ erro: "O parâmetro busca deve ser um texto válido." });
      return;
    }

    const { rows } = await banco.query<Produto>(`
      SELECT ${camposProduto}
      FROM produtos
      WHERE $1::text = ''
        OR strpos(lower(nome), lower($1)) > 0
        OR strpos(lower(codigo), lower($1)) > 0
      ORDER BY nome, id_produto
    `, [busca.trim()]);

    res.json(rows);
  });

  rotas.post<{}, Produto | { erro: string }, unknown>("/", json({ limit: "16kb" }), async (req, res) => {
    if (req.is("application/json") === false) {
      res.status(415).json({ erro: "Envie o corpo como application/json." });
      return;
    }

    if (typeof req.body !== "object" || req.body === null || Array.isArray(req.body)) {
      res.status(400).json({ erro: "O corpo da requisição deve ser um objeto JSON." });
      return;
    }

    const dados = req.body as Record<string, unknown>;
    const nome = normalizarTexto(dados.nome, 150);
    const codigo = normalizarTexto(dados.codigo, 50);
    const { quantidade_inicial, estoque_minimo } = dados;

    if (nome === undefined || codigo === undefined) {
      res.status(400).json({ erro: "Informe um nome de até 150 caracteres e um código de até 50 caracteres." });
      return;
    }

    if (!quantidadeValida(quantidade_inicial) || !quantidadeValida(estoque_minimo)) {
      res.status(400).json({ erro: "A quantidade inicial e o estoque mínimo devem ser inteiros de 0 a 2147483647." });
      return;
    }

    const { rows } = await banco.query<Produto>(`
      INSERT INTO produtos (nome, codigo, quantidade_atual, estoque_minimo)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (codigo) DO NOTHING
      RETURNING ${camposProduto}
    `, [nome, codigo, quantidade_inicial, estoque_minimo]);

    const [produto] = rows;
    if (produto === undefined) {
      res.status(409).json({ erro: "Já existe um produto com esse código." });
      return;
    }

    res.status(201).json(produto);
  });

  return rotas;
}
