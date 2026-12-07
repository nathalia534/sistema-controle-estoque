import "dotenv/config";
import { readFile } from "node:fs/promises";
import { Client } from "pg";
import { gerarHashSenha } from "../src/senhas.js";

class ErroDemo extends Error {}

function senhaDemo(variavel: string): string {
  const senha = process.env[variavel];
  if (!senha || !senha.trim() || senha.length < 12 || senha.length > 128) {
    throw new ErroDemo(`Informe uma senha fictícia de 12 a 128 caracteres em ${variavel}.`);
  }
  return senha;
}

async function prepararDemo() {
  if (process.env.NODE_ENV !== "development") {
    throw new ErroDemo("Defina NODE_ENV=development para preparar o banco de demonstração.");
  }

  const url = URL.parse(process.env.DEMO_DATABASE_URL ?? "");
  if (!url || !["postgresql:", "postgres:"].includes(url.protocol)
    || !["localhost", "127.0.0.1"].includes(url.hostname)
    || url.pathname !== "/estoque_demo" || !url.username) {
    throw new ErroDemo("Aponte DEMO_DATABASE_URL explicitamente para o banco estoque_demo em localhost.");
  }

  const senhaAdmin = senhaDemo("DEMO_ADMIN_PASSWORD");
  const senhaFuncionario = senhaDemo("DEMO_FUNCIONARIO_PASSWORD");

  const cliente = new Client({
    host: "127.0.0.1",
    port: Number(url.port || "5432"),
    database: "estoque_demo",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: false,
    options: "-c search_path=public",
    connectionTimeoutMillis: 5_000
  });

  await cliente.connect();
  try {
    const { rows: [destino] } = await cliente.query<{ banco: string; endereco: string }>(`
      SELECT current_database() AS banco, host(inet_server_addr()) AS endereco
    `);
    if (destino?.banco !== "estoque_demo" || destino.endereco !== "127.0.0.1") {
      throw new ErroDemo("A inicialização exige o banco estoque_demo na interface local.");
    }

    // O bloqueio da sessão cobre a migration e a inserção, inclusive em execuções simultâneas.
    await cliente.query("SELECT pg_advisory_lock(537041)");
    const { rows: [tabelas] } = await cliente.query<{
      usuarios: boolean;
      produtos: boolean;
      movimentacoes: boolean;
    }>(`
      SELECT to_regclass('public.usuarios') IS NOT NULL AS usuarios,
             to_regclass('public.produtos') IS NOT NULL AS produtos,
             to_regclass('public.movimentacoes_estoque') IS NOT NULL AS movimentacoes
    `);

    if (!tabelas) {
      throw new ErroDemo("Não foi possível verificar o schema do banco de demonstração.");
    }
    if (!tabelas.usuarios && !tabelas.produtos && !tabelas.movimentacoes) {
      const migration = new URL("../db/migrations/001_criar_tabelas_estoque.sql", import.meta.url);
      await cliente.query(await readFile(migration, "utf8"));
    } else if (!tabelas.usuarios || !tabelas.produtos || !tabelas.movimentacoes) {
      throw new ErroDemo("O schema de demonstração está incompleto. Prepare um banco estoque_demo vazio.");
    }

    const [hashAdmin, hashFuncionario] = await Promise.all([
      gerarHashSenha(senhaAdmin),
      gerarHashSenha(senhaFuncionario)
    ]);
    await cliente.query("BEGIN");
    await cliente.query(`
      INSERT INTO usuarios (nome, login, senha_hash, perfil)
      VALUES ('Administração de demonstração', 'demo_admin', $1, 'ADMIN'),
             ('Funcionário de demonstração', 'demo_funcionario', $2, 'FUNCIONARIO')
      ON CONFLICT (login) DO NOTHING
    `, [hashAdmin, hashFuncionario]);
    await cliente.query(`
      INSERT INTO produtos (nome, codigo, quantidade_atual, estoque_minimo)
      VALUES ('Arroz 5 kg', '001', 20, 5),
             ('Feijão 1 kg', '002', 12, 5),
             ('Açúcar 1 kg', '003', 3, 5)
      ON CONFLICT (codigo) DO NOTHING
    `);
    await cliente.query("COMMIT");
    console.log("Dados fictícios disponíveis no banco estoque_demo. Cadastros existentes foram preservados.");
  } finally {
    await cliente.end();
  }
}

prepararDemo().catch((erro: unknown) => {
  console.error(erro instanceof ErroDemo ? erro.message : "Não foi possível preparar o banco de demonstração. Confira a conexão e o schema local.");
  process.exitCode = 1;
});
