import "dotenv/config";
import { isIPv4 } from "node:net";
import { Pool } from "pg";
import { criarApp, origemWebPadrao } from "./app.js";

const porta = Number(process.env.PORT ?? "3000");
if (!Number.isInteger(porta) || porta < 1 || porta > 65_535) {
  throw new Error("Defina PORT como um inteiro de 1 a 65535.");
}

const hostLocal = "127.0.0.1";
const host = process.env.API_HOST ?? hostLocal;
const [primeiro = 0, segundo = 0] = host.split(".").map(Number);
const ipPrivado = isIPv4(host) && (primeiro === 10 || (primeiro === 192 && segundo === 168)
  || (primeiro === 172 && segundo >= 16 && segundo <= 31));
if (host !== hostLocal && (process.env.NODE_ENV !== "development" || !ipPrivado)) {
  throw new Error("Para acesso pela rede local, defina NODE_ENV=development e use o IP privado do computador em API_HOST.");
}

const origemWeb = process.env.WEB_ORIGIN ?? origemWebPadrao;
const origem = URL.parse(origemWeb);
if (!origem || !["http:", "https:"].includes(origem.protocol) || origem.origin !== origemWeb) {
  throw new Error(`Defina WEB_ORIGIN com a origem exata do frontend, por exemplo ${origemWebPadrao}.`);
}

const banco = new Pool({
  connectionString: process.env.DATABASE_URL || undefined,
  host: process.env.PGHOST ?? hostLocal,
  connectionTimeoutMillis: 3_000
});
banco.on("error", (erro) => {
  console.error("Falha em uma conexão ociosa com o PostgreSQL.", erro);
});

const servidor = criarApp(banco, { host, origemWeb }).listen(porta, host);
servidor.once("listening", () => {
  console.log(`API disponível em http://${host}:${porta}`);
});
servidor.once("error", (erro) => {
  console.error("Falha ao iniciar a API.", erro);
  process.exitCode = 1;
});
