import express, { type ErrorRequestHandler } from "express";
import { extname, join } from "node:path";
import type { Pool } from "pg";
import { criarAutenticacao } from "./autenticacao.js";
import { criarRotasProdutos } from "./produtos.js";
import { criarRotasMovimentacoes } from "./rotas-movimentacoes.js";

interface OpcoesApp {
  host?: string;
  origemWeb?: string;
  producao?: boolean;
  frontend?: string;
  confiarProxy?: boolean;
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
      console.error("Falha ao processar requisição.");
      res.status(500).json({ erro: "Erro interno do servidor." });
  }
};

const politicaConteudo = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'"
].join("; ");
const consultaSaude = { text: "SELECT 1", query_timeout: 3_000 };

export function criarApp(banco: Pool, {
  host = "127.0.0.1", origemWeb = origemWebPadrao, producao = false, frontend, confiarProxy = false
}: OpcoesApp = {}) {
  const app = express();
  app.disable("x-powered-by");
  if (confiarProxy) app.set("trust proxy", 1);
  const urlWeb = new URL(origemWeb);

  app.use((req, res, next) => {
    const hostRecebido = req.hostname?.toLowerCase();
    const hostPermitido = producao
      ? req.get("host")?.toLowerCase() === urlWeb.host
      : hostRecebido === "127.0.0.1" || hostRecebido === "localhost" || hostRecebido === host;
    if (!hostPermitido) {
      res.status(403).json({ erro: "Host não autorizado." });
      return;
    }

    if (producao) {
      res.set("Content-Security-Policy", politicaConteudo);
      res.set("X-Content-Type-Options", "nosniff");
      res.set("Referrer-Policy", "no-referrer");
      if (urlWeb.protocol === "https:") {
        res.set("Strict-Transport-Security", "max-age=31536000");
      }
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
    if (producao) {
      if (origem && origem !== origemWeb) {
        res.status(403).json({ erro: "Origem web não autorizada." });
        return;
      }
      next();
      return;
    }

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

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/health/ready", async (_req, res) => {
    try {
      await banco.query(consultaSaude);
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "indisponivel" });
    }
  });

  const autenticacao = criarAutenticacao(banco);
  app.use("/api/auth", autenticacao.rotas);
  app.use("/api/produtos", autenticacao.exigirSessao, criarRotasProdutos(banco));
  app.use("/api/movimentacoes", autenticacao.exigirSessao, criarRotasMovimentacoes(banco));

  app.use("/api", (_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });

  if (frontend) {
    app.use(express.static(frontend, { index: false, redirect: false }));
    app.get("/{*rota}", (req, res, next) => {
      const caminho = req.path;
      if (extname(caminho) || caminho.split("/").some((parte) => parte.startsWith(".")) || !req.accepts("html")) {
        next();
        return;
      }

      res.set("Cache-Control", "no-cache");
      res.sendFile(join(frontend, "index.html"));
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ erro: "Rota não encontrada." });
  });

  app.use(tratarErros);
  return app;
}
