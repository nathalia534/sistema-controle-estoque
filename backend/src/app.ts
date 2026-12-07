import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { criarAutenticacao } from "./autenticacao.js";
import { criarRotasProdutos } from "./produtos.js";
import { criarRotasMovimentacoes } from "./rotas-movimentacoes.js";

interface OpcoesApp {
  host?: string;
  origemWeb?: string;
}

export const origemWebPadrao = "http://localhost:4200";

const tratarErros: ErrorRequestHandler = (erro: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(erro);
    return;
  }

  const status = typeof erro === "object" && erro !== null && "status" in erro
    ? erro.status
    : undefined;

  switch (status) {
    case 400:
      res.status(400).json({ erro: "Corpo JSON inválido." });
      return;
    case 413:
      res.status(413).json({ erro: "Corpo da requisição excede o limite permitido." });
      return;
    case 415:
      res.status(415).json({ erro: "Formato do corpo não suportado." });
      return;
    default:
      console.error("Falha ao processar requisição.", erro);
      res.status(500).json({ erro: "Erro interno do servidor." });
  }
};

export function criarApp(banco: Pool, { host = "127.0.0.1", origemWeb = origemWebPadrao }: OpcoesApp = {}) {
  const app = express();
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    const hostRecebido = req.hostname?.toLowerCase();
    if (hostRecebido !== "127.0.0.1" && hostRecebido !== "localhost" && hostRecebido !== host) {
      res.status(403).json({ erro: "Acesso restrito ao ambiente local." });
      return;
    }

    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.vary("Origin");
    const origem = req.get("origin");
    if (!origem) {
      next();
      return;
    }

    if (origem !== origemWeb) {
      res.status(403).json({ erro: "Origem web não autorizada." });
      return;
    }

    res.set("Access-Control-Allow-Origin", origemWeb);
    res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }

    next();
  });

  const autenticacao = criarAutenticacao(banco);
  app.use("/api/auth", autenticacao.rotas);
  app.use("/api/produtos", autenticacao.exigirSessao, criarRotasProdutos(banco));
  app.use("/api/movimentacoes", autenticacao.exigirSessao, criarRotasMovimentacoes(banco));

  app.use((_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });

  app.use(tratarErros);
  return app;
}
