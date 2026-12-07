import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import { registrarMovimentacao, type UsuarioAutenticado } from "../src/movimentacoes.js";

const bancoSemConexao = {
  connect(): never {
    assert.fail("A validação deveria ocorrer antes da conexão com o banco.");
  }
} as unknown as Pool;

const responsavel = { id_usuario: 1 };
const entradaValida = { id_produto: 1, tipo: "ENTRADA", quantidade: 1 };

async function confirmarDadosInvalidos(dados: unknown) {
  await assert.rejects(registrarMovimentacao(bancoSemConexao, dados, responsavel), {
    name: "ErroMovimentacao",
    codigo: "DADOS_INVALIDOS"
  });
}

test("rejeita dados ausentes ou fora do formato de objeto", async () => {
  for (const dados of [undefined, null, [entradaValida], "entrada", 1]) {
    await confirmarDadosInvalidos(dados);
  }
});

test("rejeita identificadores de produto inválidos", async () => {
  for (const id_produto of [undefined, 0, -1, 1.5, 2_147_483_648, "1"]) {
    await confirmarDadosInvalidos({ ...entradaValida, id_produto });
  }
});

test("rejeita tipos de movimentação fora do contrato", async () => {
  for (const tipo of [undefined, "AJUSTE", " entrada ", "SAÍDA", "", 1]) {
    await confirmarDadosInvalidos({ ...entradaValida, tipo });
  }
});

test("exige quantidade inteira positiva nas entradas e saídas", async () => {
  for (const quantidade of [undefined, 0, -1, 1.5, "1", Infinity, 2_147_483_648]) {
    await confirmarDadosInvalidos({ ...entradaValida, quantidade });
    await confirmarDadosInvalidos({ ...entradaValida, tipo: "SAIDA", quantidade });
  }
});

test("exige um contexto de responsável válido mesmo com id_usuario nos dados", async () => {
  const dados = { ...entradaValida, id_usuario: responsavel.id_usuario };
  const contextosInvalidos = [undefined, { id_usuario: 0 }, { id_usuario: 2_147_483_648 }];

  for (const contexto of contextosInvalidos) {
    await assert.rejects(registrarMovimentacao(bancoSemConexao, dados, contexto as UsuarioAutenticado), {
      name: "ErroMovimentacao",
      codigo: "RESPONSAVEL_INVALIDO"
    });
  }
});
