import { createHash, randomBytes } from "node:crypto";
import { Router, type RequestHandler, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import type { Pool } from "pg";
import { receberJson } from "./http.js";
import type { UsuarioAutenticado } from "./movimentacoes.js";
import { gerarHashSenha, verificarSenha } from "./senhas.js";

interface UsuarioSessao extends UsuarioAutenticado {
  nome: string;
  login: string;
  perfil: "ADMIN" | "FUNCIONARIO";
}

interface Sessao {
  idUsuario: number;
  expiraEm: number;
}

declare module "express-serve-static-core" {
  interface Locals {
    usuario?: UsuarioSessao;
  }
}

const duracaoSessao = 8 * 60 * 60 * 1_000;
const camposUsuario = "id_usuario, nome, login, perfil";

function lerCredenciais(corpo: unknown) {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) {
    return undefined;
  }

  const { login, senha } = corpo as Record<string, unknown>;
  if (typeof login !== "string" || typeof senha !== "string") {
    return undefined;
  }

  const loginNormalizado = login.trim();
  if (!loginNormalizado || [...loginNormalizado].length > 100 || /[\0\p{Surrogate}]/u.test(loginNormalizado)
    || !senha || Buffer.byteLength(senha) > 512 || /\p{Surrogate}/u.test(senha)) {
    return undefined;
  }

  return { login: loginNormalizado, senha };
}

function resumirToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function lerChaveSessao(autorizacao: string | undefined) {
  const token = /^Bearer ([\w-]{43})$/i.exec(autorizacao ?? "")?.[1];
  return token ? resumirToken(token) : undefined;
}

function negarSessao(res: Response) {
  res.set("WWW-Authenticate", "Bearer");
  res.status(401).json({ erro: "Entre para acessar o sistema." });
}

export const exigirAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.usuario?.perfil !== "ADMIN") {
    res.status(403).json({ erro: "Somente administradores podem cadastrar produtos." });
    return;
  }

  next();
};

export function criarAutenticacao(banco: Pick<Pool, "query">) {
  const rotas = Router();
  const sessoes = new Map<string, Sessao>();
  let hashDesconhecido: Promise<string> | undefined;

  const exigirSessao: RequestHandler = async (req, res, next) => {
    const chave = lerChaveSessao(req.get("authorization"));
    const sessao = chave ? sessoes.get(chave) : undefined;
    if (!chave || !sessao || sessao.expiraEm <= Date.now()) {
      if (chave) sessoes.delete(chave);
      negarSessao(res);
      return;
    }

    const { rows: [usuario] } = await banco.query<UsuarioSessao>(`
      SELECT ${camposUsuario} FROM usuarios WHERE id_usuario = $1 AND ativo
    `, [sessao.idUsuario]);
    if (!usuario || sessoes.get(chave) !== sessao || sessao.expiraEm <= Date.now()) {
      sessoes.delete(chave);
      negarSessao(res);
      return;
    }

    res.locals.usuario = usuario;
    next();
  };

  const limitarTentativas = rateLimit({
    windowMs: 60_000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { erro: "Muitas tentativas de acesso. Aguarde e tente novamente." }
  });

  rotas.post("/login", limitarTentativas, ...receberJson, async (req, res) => {
    const credenciais = lerCredenciais(req.body);
    if (!credenciais) {
      res.status(400).json({ erro: "Informe um login e uma senha válidos." });
      return;
    }

    const { rows: [registro] } = await banco.query<UsuarioSessao & { senha_hash: string }>(`
      SELECT ${camposUsuario}, senha_hash FROM usuarios WHERE login = $1 AND ativo
    `, [credenciais.login]);
    const hashValido = registro?.senha_hash.startsWith("$argon2id$") ? registro.senha_hash : undefined;
    const hashSenha = hashValido ?? await (hashDesconhecido ??= gerarHashSenha(randomBytes(32).toString("base64url")));
    const senhaValida = await verificarSenha(hashSenha, credenciais.senha);
    if (!registro || !hashValido || !senhaValida) {
      res.status(401).json({ erro: "Login ou senha inválidos." });
      return;
    }

    const token = randomBytes(32).toString("base64url");
    const agora = Date.now();
    for (const [chave, sessao] of sessoes) {
      if (sessao.expiraEm <= agora) sessoes.delete(chave);
    }
    const { senha_hash: _senha, ...usuario } = registro;
    sessoes.set(resumirToken(token), { idUsuario: usuario.id_usuario, expiraEm: agora + duracaoSessao });
    res.json({ token, usuario });
  });

  rotas.post("/logout", exigirSessao, (req, res) => {
    const chave = lerChaveSessao(req.get("authorization"));
    if (chave) sessoes.delete(chave);
    res.sendStatus(204);
  });

  return { rotas, exigirSessao };
}
