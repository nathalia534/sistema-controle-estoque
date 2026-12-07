import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { Pool } from "pg";
import { criarApp } from "../src/app.js";
import { ErroMovimentacao, registrarMovimentacao, type UsuarioAutenticado } from "../src/movimentacoes.js";

const connectionString = process.env.TEST_DATABASE_URL;
assert.ok(connectionString, "Defina TEST_DATABASE_URL com a URL de um banco PostgreSQL descartável.");

const esquema = `teste_estoque_${randomUUID().replaceAll("-", "")}`;
const administrador = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });
const urlIsolada = new URL(connectionString);
urlIsolada.searchParams.set("options", `-c search_path=${esquema}`);
urlIsolada.searchParams.set("application_name", esquema);
const banco = new Pool({ connectionString: urlIsolada.href, connectionTimeoutMillis: 5_000, max: 4 });
let esquemaCriado = false;
let responsavel: UsuarioAutenticado;

before(async () => {
  await administrador.query(`CREATE SCHEMA ${esquema}`);
  esquemaCriado = true;
  const { rows } = await banco.query<{ esquema: string }>("SELECT current_schema() AS esquema");
  assert.equal(rows[0]?.esquema, esquema);

  const migration = new URL("../db/migrations/001_criar_tabelas_estoque.sql", import.meta.url);
  await banco.query(await readFile(migration, "utf8"));
  responsavel = await criarResponsavel(true);
});

after(async () => {
  try {
    await banco.end();
  } finally {
    try {
      if (esquemaCriado) await administrador.query(`DROP SCHEMA ${esquema} CASCADE`);
    } finally {
      await administrador.end();
    }
  }
});

async function criarResponsavel(ativo: boolean) {
  const { rows: [usuario] } = await banco.query<UsuarioAutenticado>(`
    INSERT INTO usuarios (nome, login, senha_hash, perfil, ativo)
    VALUES ('Usuário de teste', $1, 'fixture-sem-login', 'FUNCIONARIO', $2)
    RETURNING id_usuario
  `, [randomUUID(), ativo]);
  assert.ok(usuario);
  return usuario;
}

interface Produto {
  id_produto: number;
  nome: string;
  codigo: string;
}

async function criarProduto(quantidade: number, minimo = 0, nome = "Produto de teste") {
  const { rows: [produto] } = await banco.query<Produto>(`
    INSERT INTO produtos (nome, codigo, quantidade_atual, estoque_minimo)
    VALUES ($1, $2, $3, $4) RETURNING id_produto, nome, codigo
  `, [nome, randomUUID(), quantidade, minimo]);
  assert.ok(produto);
  return produto;
}

async function lerEstado(idProduto: number) {
  const { rows: [produto] } = await banco.query<{ quantidade_atual: number }>(
    "SELECT quantidade_atual FROM produtos WHERE id_produto = $1", [idProduto]
  );
  assert.ok(produto);
  const { rows: movimentacoes } = await banco.query(`
    SELECT id_usuario, tipo, quantidade FROM movimentacoes_estoque
    WHERE id_produto = $1 ORDER BY id_movimentacao
  `, [idProduto]);
  return { saldo: produto.quantidade_atual, movimentacoes };
}

function erroDeMovimentacao(codigo: ErroMovimentacao["codigo"]) {
  return (erro: unknown) => erro instanceof ErroMovimentacao && erro.codigo === codigo;
}

test("registra entrada e saída exata com confirmação e histórico do responsável", async () => {
  const produto = await criarProduto(4);
  const outroUsuario = await criarResponsavel(true);
  const { id_produto } = produto;

  const entrada = await registrarMovimentacao(banco, {
    id_produto, tipo: "ENTRADA", quantidade: 3, id_usuario: outroUsuario.id_usuario
  }, responsavel);
  const saida = await registrarMovimentacao(banco, { id_produto, tipo: "SAIDA", quantidade: 7 }, responsavel);

  assert.deepEqual(entrada, { produto, tipo: "ENTRADA", quantidade: 3, estoque_anterior: 4, estoque_atualizado: 7 });
  assert.deepEqual(saida, { produto, tipo: "SAIDA", quantidade: 7, estoque_anterior: 7, estoque_atualizado: 0 });
  assert.deepEqual(await lerEstado(id_produto), {
    saldo: 0,
    movimentacoes: [
      { id_usuario: responsavel.id_usuario, tipo: "ENTRADA", quantidade: 3 },
      { id_usuario: responsavel.id_usuario, tipo: "SAIDA", quantidade: 7 }
    ]
  });
});

test("rejeita saída acima do saldo sem alterar o produto ou registrar histórico", async () => {
  const { id_produto } = await criarProduto(5);
  await assert.rejects(
    registrarMovimentacao(banco, { id_produto, tipo: "SAIDA", quantidade: 6 }, responsavel),
    erroDeMovimentacao("ESTOQUE_INSUFICIENTE")
  );
  assert.deepEqual(await lerEstado(id_produto), { saldo: 5, movimentacoes: [] });
});

test("rejeita dados inválidos, produto ausente e responsável inativo", async () => {
  const { id_produto } = await criarProduto(5);
  const movimento = { id_produto, tipo: "ENTRADA", quantidade: 1 };

  for (const dados of [
    { ...movimento, id_produto: 0 }, { ...movimento, tipo: "AJUSTE" },
    ...[0, -1, 1.5, "2", 2_147_483_648].map((quantidade) => ({ ...movimento, quantidade }))
  ]) {
    await assert.rejects(registrarMovimentacao(banco, dados, responsavel), erroDeMovimentacao("DADOS_INVALIDOS"));
  }

  const ausente = await criarProduto(1);
  await banco.query("DELETE FROM produtos WHERE id_produto = $1", [ausente.id_produto]);
  await assert.rejects(
    registrarMovimentacao(banco, { ...movimento, id_produto: ausente.id_produto }, responsavel),
    erroDeMovimentacao("PRODUTO_NAO_ENCONTRADO")
  );
  const usuarioInativo = await criarResponsavel(false);
  await assert.rejects(registrarMovimentacao(banco, movimento, usuarioInativo), erroDeMovimentacao("RESPONSAVEL_INVALIDO"));
  assert.deepEqual(await lerEstado(id_produto), { saldo: 5, movimentacoes: [] });
});

test("rejeita entrada que excede o limite INTEGER do PostgreSQL", async () => {
  const { id_produto } = await criarProduto(2_147_483_647);
  await assert.rejects(
    registrarMovimentacao(banco, { id_produto, tipo: "ENTRADA", quantidade: 1 }, responsavel),
    erroDeMovimentacao("LIMITE_DE_ESTOQUE")
  );
  assert.deepEqual(await lerEstado(id_produto), { saldo: 2_147_483_647, movimentacoes: [] });
});

test("reverte a alteração do estoque se o PostgreSQL rejeitar o registro do histórico", async () => {
  const { id_produto } = await criarProduto(5);
  await banco.query(`
    CREATE FUNCTION recusar_movimentacao_teste() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      RAISE EXCEPTION 'Falha simulada no registro de movimentação';
    END;
    $$;
    CREATE TRIGGER recusar_movimentacao_teste BEFORE INSERT ON movimentacoes_estoque
    FOR EACH ROW EXECUTE FUNCTION recusar_movimentacao_teste();
  `);

  try {
    await assert.rejects(
      registrarMovimentacao(banco, { id_produto, tipo: "ENTRADA", quantidade: 3 }, responsavel),
      { message: "Falha simulada no registro de movimentação" }
    );
    assert.deepEqual(await lerEstado(id_produto), { saldo: 5, movimentacoes: [] });
  } finally {
    await banco.query(`
      DROP TRIGGER recusar_movimentacao_teste ON movimentacoes_estoque;
      DROP FUNCTION recusar_movimentacao_teste();
    `);
  }
});

async function aguardarTransacoesBloqueadas() {
  const prazo = Date.now() + 5_000;
  while (Date.now() < prazo) {
    const { rows: [linha] } = await administrador.query<{ total: number }>(`
      SELECT count(*)::integer AS total FROM pg_stat_activity
      WHERE application_name = $1 AND wait_event_type = 'Lock'
    `, [esquema]);
    if (linha?.total === 2) return true;
    await esperar(20);
  }
  return false;
}

async function movimentarSimultaneamente(dados: { id_produto: number; tipo: "ENTRADA" | "SAIDA"; quantidade: number }) {
  const barreira = await banco.connect();
  let rollbackConcluido = false;

  try {
    await barreira.query("BEGIN");
    await barreira.query("SELECT id_produto FROM produtos WHERE id_produto = $1 FOR UPDATE", [dados.id_produto]);
    const pendentes = Promise.allSettled([
      registrarMovimentacao(banco, dados, responsavel),
      registrarMovimentacao(banco, dados, responsavel)
    ]);
    const houveSobreposicao = await aguardarTransacoesBloqueadas();
    await barreira.query("ROLLBACK");
    rollbackConcluido = true;

    const resultados = await pendentes;
    assert.ok(houveSobreposicao, "As duas movimentações deveriam aguardar o bloqueio da mesma linha.");
    return resultados;
  } finally {
    barreira.release(!rollbackConcluido);
  }
}

test("duas saídas concorrentes sobre o mesmo saldo confirmam uma única movimentação", async () => {
  const produto = await criarProduto(10);
  const { id_produto } = produto;
  const resultados = await movimentarSimultaneamente({ id_produto, tipo: "SAIDA", quantidade: 7 });
  const confirmadas = resultados.filter((resultado) => resultado.status === "fulfilled");
  const rejeitadas = resultados.filter((resultado) => resultado.status === "rejected");
  assert.deepEqual(confirmadas.map(({ value }) => value), [
    { produto, tipo: "SAIDA", quantidade: 7, estoque_anterior: 10, estoque_atualizado: 3 }
  ]);
  assert.equal(rejeitadas.length, 1);
  assert.ok(erroDeMovimentacao("ESTOQUE_INSUFICIENTE")(rejeitadas[0]?.reason));
  assert.deepEqual(await lerEstado(id_produto), {
    saldo: 3,
    movimentacoes: [{ id_usuario: responsavel.id_usuario, tipo: "SAIDA", quantidade: 7 }]
  });
});

test("duas entradas concorrentes acumulam estoque sem perder atualizações", async () => {
  const produto = await criarProduto(5);
  const { id_produto } = produto;
  const resultados = await movimentarSimultaneamente({ id_produto, tipo: "ENTRADA", quantidade: 4 });
  const confirmacoes = resultados.map((resultado) => {
    assert.equal(resultado.status, "fulfilled");
    return resultado.value;
  });
  confirmacoes.sort((a, b) => a.estoque_anterior - b.estoque_anterior);
  assert.deepEqual(confirmacoes, [
    { produto, tipo: "ENTRADA", quantidade: 4, estoque_anterior: 5, estoque_atualizado: 9 },
    { produto, tipo: "ENTRADA", quantidade: 4, estoque_anterior: 9, estoque_atualizado: 13 }
  ]);
  const registro = { id_usuario: responsavel.id_usuario, tipo: "ENTRADA", quantidade: 4 };
  assert.deepEqual(await lerEstado(id_produto), { saldo: 13, movimentacoes: [registro, registro] });
});

test("consulta o estoque baixo na API de produtos sem publicar uma rota de movimentação", async () => {
  const abaixo = await criarProduto(1, 2, "Consulta de estoque abaixo");
  const igual = await criarProduto(2, 2, "Consulta de estoque igual");
  const acima = await criarProduto(3, 2, "Consulta de estoque acima");
  const servidor = criarApp(banco).listen(0, "127.0.0.1");

  try {
    await once(servidor, "listening");
    const endereco = servidor.address();
    assert.ok(endereco && typeof endereco !== "string");
    const base = `http://127.0.0.1:${endereco.port}/api`;
    const busca = "/produtos?busca=Consulta+de+estoque";
    const listagem = await fetch(base + busca);
    const estoqueBaixo = await fetch(`${base}${busca}&estoque_baixo=true`);
    assert.equal(listagem.status, 200);
    assert.equal(estoqueBaixo.status, 200);

    const todos = await listagem.json() as (Produto & { estoque_baixo: boolean })[];
    const filtrados = await estoqueBaixo.json() as typeof todos;
    assert.deepEqual(todos.map(({ id_produto, estoque_baixo }) => [id_produto, estoque_baixo]), [
      [abaixo.id_produto, true], [acima.id_produto, false], [igual.id_produto, true]
    ]);
    assert.deepEqual(filtrados.map(({ id_produto }) => id_produto), [abaixo.id_produto, igual.id_produto]);

    const registro = await fetch(`${base}/movimentacoes`, { method: "POST" });
    assert.equal(registro.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => {
      servidor.close((erro) => erro ? reject(erro) : resolve());
    });
  }
});
