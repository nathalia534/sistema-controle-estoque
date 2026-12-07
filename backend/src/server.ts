import "dotenv/config";
import { existsSync } from "node:fs";
import { isIPv4 } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { criarApp, origemWebPadrao } from "./app.js";
import { criarBanco } from "./banco.js";

const producao = process.env.NODE_ENV === "production";
const porta = Number(process.env.PORT ?? (producao ? "" : "3000"));
if (!Number.isInteger(porta) || porta < 1 || porta > 65_535) {
  throw new Error("Defina PORT como um inteiro de 1 a 65535.");
}

const hostLocal = "127.0.0.1";
const host = process.env.API_HOST ?? (producao ? "0.0.0.0" : hostLocal);
const [primeiro = 0, segundo = 0] = host.split(".").map(Number);
const ipPrivado = isIPv4(host) && (primeiro === 10 || (primeiro === 192 && segundo === 168)
  || (primeiro === 172 && segundo >= 16 && segundo <= 31));
if (producao && ![hostLocal, "0.0.0.0"].includes(host)) {
  throw new Error("Use 0.0.0.0 ou 127.0.0.1 em API_HOST no modo de produção.");
}
if (!producao && host !== hostLocal && (process.env.NODE_ENV !== "development" || !ipPrivado)) {
  throw new Error("Para acesso pela rede local, defina NODE_ENV=development e use o IP privado do computador em API_HOST.");
}

const origemWeb = process.env.WEB_ORIGIN ?? (producao ? "" : origemWebPadrao);
const origem = URL.parse(origemWeb);
if (!origem || !["http:", "https:"].includes(origem.protocol) || origem.origin !== origemWeb) {
  throw new Error(`Defina WEB_ORIGIN com a origem exata do frontend, por exemplo ${origemWebPadrao}.`);
}
if (producao && origem.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(origem.hostname)) {
  throw new Error("Defina uma origem HTTPS para publicação. HTTP é aceito apenas no loopback.");
}

const frontend = producao
  ? fileURLToPath(new URL("../../frontend/dist/estoque-frontend/browser/", import.meta.url))
  : undefined;
if (frontend && !existsSync(join(frontend, "index.html"))) {
  throw new Error("Compile o Angular com npm run build na raiz antes de iniciar o servidor de produção.");
}

const banco = criarBanco(producao);
banco.on("error", () => {
  console.error("Falha em uma conexão ociosa com o PostgreSQL.");
});

const servidor = criarApp(banco, {
  host,
  origemWeb,
  producao,
  frontend,
  confiarProxy: producao && process.env.TRUST_PROXY_ONE_HOP === "true"
}).listen(porta, host);
servidor.once("listening", () => {
  console.log(`API disponível em http://${host}:${porta}`);
});
servidor.once("error", () => {
  console.error("Falha ao iniciar a API. Verifique a porta e o endereço de escuta.");
  process.exitCode = 1;
});
