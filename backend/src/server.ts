import "dotenv/config";
import { Pool } from "pg";
import { criarApp } from "./app.js";

const porta = Number(process.env.PORT ?? "3000");
if (!Number.isInteger(porta) || porta < 1 || porta > 65_535) {
  throw new Error("Defina PORT como um inteiro de 1 a 65535.");
}

const host = "127.0.0.1";
const banco = new Pool({
  host: process.env.PGHOST ?? host,
  connectionTimeoutMillis: 3_000
});
banco.on("error", (erro) => {
  console.error("Falha em uma conexão ociosa com o PostgreSQL.", erro);
});

const servidor = criarApp(banco).listen(porta, host);
servidor.once("listening", () => {
  console.log(`API disponível em http://${host}:${porta}`);
});
servidor.once("error", (erro) => {
  console.error("Falha ao iniciar a API.", erro);
  process.exitCode = 1;
});
