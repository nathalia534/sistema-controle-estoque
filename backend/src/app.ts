import express, { type ErrorRequestHandler } from "express";
import type { Pool } from "pg";
import { criarRotasProdutos } from "./produtos.js";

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

export function criarApp(banco: Pick<Pool, "query">) {
  const app = express();
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    const host = req.hostname?.toLowerCase();
    if (host !== "127.0.0.1" && host !== "localhost") {
      res.status(403).json({ erro: "Acesso restrito ao ambiente local." });
      return;
    }

    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/produtos", criarRotasProdutos(banco));

  app.use((_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });

  app.use(tratarErros);
  return app;
}
