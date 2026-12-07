import { stdin } from "node:process";
import { criarBanco } from "./banco.js";
import { gerarHashSenha } from "./senhas.js";

async function lerSenha(): Promise<string> {
  if (stdin.isTTY) throw new Error("Forneça a senha pela entrada padrão usando um prompt oculto.");
  const partes: Buffer[] = [];
  let bytes = 0;
  for await (const parte of stdin) {
    partes.push(parte);
    bytes += parte.length;
    if (bytes > 514) throw new Error("A senha excede o limite permitido.");
  }
  const senha = Buffer.concat(partes).toString("utf8").replace(/\r?\n$/u, "");
  if ([...senha].length < 16 || Buffer.byteLength(senha) > 512 || /[\r\n\0]/u.test(senha) || !senha.trim()) {
    throw new Error("Use uma senha privada de pelo menos 16 caracteres e até 512 bytes, em uma linha.");
  }
  return senha;
}

async function cadastrarUsuario(): Promise<void> {
  const nome = process.env.ESTOQUE_USUARIO_NOME?.trim() ?? "";
  const login = process.env.ESTOQUE_USUARIO_LOGIN?.trim() ?? "";
  const perfil = process.env.ESTOQUE_USUARIO_PERFIL;
  if (!nome || [...nome].length > 150 || !login || [...login].length > 100
    || /[\0\p{Surrogate}]/u.test(nome + login) || !["ADMIN", "FUNCIONARIO"].some((papel) => perfil === papel)) {
    throw new Error("Defina ESTOQUE_USUARIO_NOME, ESTOQUE_USUARIO_LOGIN e ESTOQUE_USUARIO_PERFIL (ADMIN ou FUNCIONARIO).");
  }
  if (/^demo_(admin|funcionario)$/iu.test(login)) {
    throw new Error("Use um login privado dedicado à publicação.");
  }

  const senhaHash = await gerarHashSenha(await lerSenha());
  const banco = criarBanco(true);
  let inserido;
  try {
    ({ rowCount: inserido } = await banco.query(`
      INSERT INTO usuarios (nome, login, senha_hash, perfil)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (login) DO NOTHING
    `, [nome, login, senhaHash, perfil]));
  } catch {
    throw new Error("Falha ao cadastrar o usuário. Verifique a conexão e se a migration foi aplicada.");
  } finally {
    await banco.end();
  }
  if (!inserido) throw new Error("Este login já existe. A conta existente foi preservada.");
  console.log("Usuário cadastrado.");
}

cadastrarUsuario().catch((erro: Error) => {
  console.error(erro.message);
  process.exitCode = 1;
});
