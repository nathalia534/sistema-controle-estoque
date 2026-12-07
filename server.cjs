const { existsSync } = require("node:fs");
const { join } = require("node:path");

const entrada = "./backend/dist/server.js";

if (!existsSync(join(__dirname, entrada))) {
  console.error("Servidor compilado ausente. Execute npm run build na raiz antes de iniciar.");
  process.exitCode = 1;
} else {
  import(entrada).catch((erro) => {
    console.error("Falha ao carregar o servidor:", erro.message);
    process.exitCode = 1;
  });
}
