import assert from "node:assert/strict";
import { test } from "node:test";
import { configurarBancoProducao } from "../src/banco.js";
import { inteiroNaoNegativo } from "../src/validacao.js";

test("aceita zero e inteiros positivos até o limite do PostgreSQL", () => {
  for (const numero of [0, 1, 42, 2_147_483_647]) {
    assert.equal(inteiroNaoNegativo(numero), true, `Valor ${numero}`);
  }
});

test("rejeita inteiros negativos e acima do limite do PostgreSQL", () => {
  for (const numero of [-1, -2_147_483_648, 2_147_483_648, Number.MAX_SAFE_INTEGER]) {
    assert.equal(inteiroNaoNegativo(numero), false, `Valor ${numero}`);
  }
});

test("rejeita frações, NaN e infinitos", () => {
  for (const numero of [-1.25, 0.5, 1.25, NaN, Infinity, -Infinity]) {
    assert.equal(inteiroNaoNegativo(numero), false, `Valor ${numero}`);
  }
});

test("rejeita valores de outros tipos sem convertê-los em números", () => {
  for (const valor of ["0", "12", "", null, undefined, true, false, 1n, {}, [1]]) {
    assert.equal(inteiroNaoNegativo(valor), false, `Valor ${String(valor)} do tipo ${typeof valor}`);
  }
});

test("exige TLS com verificação para PostgreSQL externo e aceita CA privada", () => {
  const config = configurarBancoProducao({
    DATABASE_URL: "postgresql://usuario@banco.example/estoque?sslmode=require",
    DATABASE_CA_PEM: "certificado de teste"
  });
  assert.deepEqual(config.ssl, { rejectUnauthorized: true, ca: "certificado de teste" });
  assert.equal(config.connectionString, "postgresql://usuario@banco.example/estoque");
  for (const opcoes of ["sslmode=disable", "sslmode=no-verify", "sslmode=verify-ca", "ssl=no-verify", "host=outro.example"]) {
    assert.throws(() => configurarBancoProducao({ DATABASE_URL: `postgresql://usuario@banco.example/estoque?${opcoes}` }), /TLS/);
  }
});

test("permite banco descartável no loopback com TLS explicitamente desativado", () => {
  const config = configurarBancoProducao({ DATABASE_URL: "postgres://usuario@127.0.0.1/estoque?sslmode=disable" });
  assert.equal(config.ssl, false);
  assert.throws(() => configurarBancoProducao({}), /DATABASE_URL/);
});
