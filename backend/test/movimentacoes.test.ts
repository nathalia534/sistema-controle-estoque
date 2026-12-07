import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { Pool } from "pg";
import { criarApp } from "../src/app.js";
import { ErroMovimentacao, registrarMovimentacao, type UsuarioAutenticado } from "../src/movimentacoes.js";
import { gerarHashSenha } from "../src/senhas.js";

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

async function comApi(executar: (base: string) => Promise<void>, conexao = banco) {
  const servidor = criarApp(conexao).listen(0, "127.0.0.1");
  try {
    await once(servidor, "listening");
    const endereco = servidor.address();
    assert.ok(endereco && typeof endereco !== "string");
    await executar(`http://127.0.0.1:${endereco.port}/api`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      servidor.close((erro) => erro ? reject(erro) : resolve());
    });
  }
}

test("informa processo e PostgreSQL disponíveis sem exigir credenciais", async () => {
  await comApi(async (base) => {
    for (const rota of ["/health", "/health/ready"]) {
      const resposta = await fetch(base + rota);
      assert.equal(resposta.status, 200);
      assert.equal(resposta.headers.get("cache-control"), "no-store");
      assert.deepEqual(await resposta.json(), { status: "ok" });
    }
  });
});

test("mantém liveness e retorna readiness 503 sem detalhes quando o banco está indisponível", async () => {
  const indisponivel = new Pool({ connectionString });
  await indisponivel.end();
  await comApi(async (base) => {
    const processo = await fetch(base + "/health");
    assert.equal(processo.status, 200);
    const banco = await fetch(base + "/health/ready");
    assert.equal(banco.status, 503);
    assert.deepEqual(await banco.json(), { status: "indisponivel" });
  }, indisponivel);
});

async function criarUsuarioApi(perfil: "ADMIN" | "FUNCIONARIO", ativo = true) {
  const login = randomUUID();
  const senha = randomBytes(20).toString("base64url");
  const nome = "Usuário HTTP de teste";
  const { rows: [usuario] } = await banco.query<{ id_usuario: number; senha_hash: string }>(`
    INSERT INTO usuarios (nome, login, senha_hash, perfil, ativo)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id_usuario, senha_hash
  `, [nome, login, await gerarHashSenha(senha), perfil, ativo]);
  assert.ok(usuario);
  assert.match(usuario.senha_hash, /^\$argon2id\$/);
  return { dados: { id_usuario: usuario.id_usuario, nome, login, perfil }, senha };
}

function postarJson(url: string, dados: unknown, token?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { method: "POST", headers, body: JSON.stringify(dados) });
}

async function iniciarSessao(base: string, usuario: Awaited<ReturnType<typeof criarUsuarioApi>>) {
  const acesso = await postarJson(`${base}/auth/login`, { login: usuario.dados.login, senha: usuario.senha });
  assert.equal(acesso.status, 200);
  const sessao = await acesso.json() as { token: unknown; usuario: unknown };
  assert.deepEqual(sessao.usuario, usuario.dados);
  assert.ok(typeof sessao.token === "string" && sessao.token.length > 0);
  return sessao.token;
}

test("consulta o estoque baixo na API de produtos com autenticação", async () => {
  const abaixo = await criarProduto(1, 2, "Consulta de estoque abaixo");
  const igual = await criarProduto(2, 2, "Consulta de estoque igual");
  const acima = await criarProduto(3, 2, "Consulta de estoque acima");
  const usuario = await criarUsuarioApi("FUNCIONARIO");

  await comApi(async (base) => {
    const token = await iniciarSessao(base, usuario);
    const headers = { Authorization: `Bearer ${token}` };
    const busca = "/produtos?busca=Consulta+de+estoque";
    const listagem = await fetch(base + busca, { headers });
    const estoqueBaixo = await fetch(`${base}${busca}&estoque_baixo=true`, { headers });
    assert.equal(listagem.status, 200);
    assert.equal(estoqueBaixo.status, 200);

    const todos = await listagem.json() as (Produto & { estoque_baixo: boolean })[];
    const filtrados = await estoqueBaixo.json() as typeof todos;
    assert.deepEqual(todos.map(({ id_produto, estoque_baixo }) => [id_produto, estoque_baixo]), [
      [abaixo.id_produto, true], [acima.id_produto, false], [igual.id_produto, true]
    ]);
    assert.deepEqual(filtrados.map(({ id_produto }) => id_produto), [abaixo.id_produto, igual.id_produto]);

    const registro = await postarJson(`${base}/movimentacoes`, { id_produto: igual.id_produto, tipo: "SAIDA", quantidade: 1 });
    assert.equal(registro.status, 401);
  });
});

test("autentica usuário ativo e revoga a sessão no logout", async () => {
  const usuario = await criarUsuarioApi("ADMIN");
  const inativo = await criarUsuarioApi("FUNCIONARIO", false);

  await comApi(async (base) => {
    assert.equal((await fetch(`${base}/produtos`)).status, 401);
    const senhaIncorreta = await postarJson(`${base}/auth/login`, {
      login: usuario.dados.login,
      senha: randomBytes(20).toString("base64url")
    });
    const contaInativa = await postarJson(`${base}/auth/login`, { login: inativo.dados.login, senha: inativo.senha });
    const contaAusente = await postarJson(`${base}/auth/login`, { login: randomUUID(), senha: inativo.senha });
    assert.deepEqual([senhaIncorreta.status, contaInativa.status, contaAusente.status], [401, 401, 401]);
    const falha = await senhaIncorreta.json();
    assert.deepEqual(await contaInativa.json(), falha);
    assert.deepEqual(await contaAusente.json(), falha);

    const token = await iniciarSessao(base, usuario);
    const headers = { Authorization: `Bearer ${token}` };
    assert.equal((await fetch(`${base}/produtos`, { headers })).status, 200);
    assert.equal((await fetch(`${base}/auth/logout`, { method: "POST", headers })).status, 204);
    assert.equal((await fetch(`${base}/produtos`, { headers })).status, 401);

    const tokenAtivo = await iniciarSessao(base, usuario);
    await banco.query("UPDATE usuarios SET ativo = false WHERE id_usuario = $1", [usuario.dados.id_usuario]);
    assert.equal((await fetch(`${base}/produtos`, { headers: { Authorization: `Bearer ${tokenAtivo}` } })).status, 401);
  });
});

test("permite a consulta para os dois perfis e reserva o cadastro de produtos ao ADMIN", async () => {
  const funcionario = await criarUsuarioApi("FUNCIONARIO");
  const admin = await criarUsuarioApi("ADMIN");
  const dados = { nome: "Produto cadastrado pela API", codigo: randomUUID(), quantidade_inicial: 4, estoque_minimo: 1 };

  await comApi(async (base) => {
    const tokenFuncionario = await iniciarSessao(base, funcionario);
    const tokenAdmin = await iniciarSessao(base, admin);
    assert.equal((await postarJson(`${base}/produtos`, dados)).status, 401);
    assert.equal((await postarJson(`${base}/produtos`, dados, tokenFuncionario)).status, 403);

    const cadastro = await postarJson(`${base}/produtos`, dados, tokenAdmin);
    assert.equal(cadastro.status, 201);
    const produto = await cadastro.json() as Produto & { quantidade_atual: number };
    assert.equal(produto.codigo, dados.codigo);
    assert.equal(produto.quantidade_atual, dados.quantidade_inicial);
    for (const token of [tokenFuncionario, tokenAdmin]) {
      const consulta = await fetch(`${base}/produtos?busca=${dados.codigo}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.equal(consulta.status, 200);
      assert.deepEqual(await consulta.json(), [produto]);
    }
  });
});

test("confirma saída HTTP com o responsável autenticado e mantém o saldo no banco", async () => {
  const funcionario = await criarUsuarioApi("FUNCIONARIO");
  const outro = await criarResponsavel(true);
  const produto = await criarProduto(20, 5);
  const movimento = { id_produto: produto.id_produto, tipo: "SAIDA", quantidade: 5 };

  await comApi(async (base) => {
    const token = await iniciarSessao(base, funcionario);
    const rejeitada = await postarJson(`${base}/movimentacoes`, { ...movimento, quantidade: 21 }, token);
    assert.equal(rejeitada.status, 409);
    const falha = await rejeitada.json() as { codigo: string };
    assert.equal(falha.codigo, "ESTOQUE_INSUFICIENTE");
    assert.deepEqual(await lerEstado(produto.id_produto), { saldo: 20, movimentacoes: [] });

    const confirmada = await postarJson(`${base}/movimentacoes`, { ...movimento, id_usuario: outro.id_usuario }, token);
    assert.equal(confirmada.status, 201);
    assert.deepEqual(await confirmada.json(), {
      produto,
      tipo: "SAIDA",
      quantidade: 5,
      estoque_anterior: 20,
      estoque_atualizado: 15
    });
    assert.deepEqual(await lerEstado(produto.id_produto), {
      saldo: 15,
      movimentacoes: [{ id_usuario: funcionario.dados.id_usuario, tipo: "SAIDA", quantidade: 5 }]
    });

    const recarregada = await fetch(`${base}/produtos?busca=${produto.codigo}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.equal(recarregada.status, 200);
    const produtos = await recarregada.json() as { quantidade_atual: number }[];
    assert.deepEqual(produtos.map((item) => item.quantidade_atual), [15]);
  });
});
