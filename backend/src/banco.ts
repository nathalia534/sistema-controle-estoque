import { Pool, type PoolConfig } from "pg";

export function configurarBancoProducao(env: NodeJS.ProcessEnv): PoolConfig {
  const url = URL.parse(env.DATABASE_URL ?? "");
  if (!url || !["postgresql:", "postgres:"].includes(url.protocol)
    || !url.hostname || !url.username || url.pathname.length < 2 || url.hash) {
    throw new Error("Defina DATABASE_URL com a URL do PostgreSQL, incluindo o usuário e o banco.");
  }

  const modo = url.searchParams.get("sslmode");
  const semTls = modo === "disable" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!semTls && modo !== null && modo !== "require" && modo !== "verify-full")
    || ["ssl", "sslcert", "sslkey", "sslrootcert", "uselibpqcompat", "host"].some((chave) => url.searchParams.has(chave))) {
    throw new Error("Use TLS verificado no PostgreSQL externo e informe a CA por DATABASE_CA_PEM, se necessário.");
  }
  url.searchParams.delete("sslmode");
  const ca = env.DATABASE_CA_PEM?.trim();

  return {
    connectionString: url.href,
    ssl: semTls ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    connectionTimeoutMillis: 3_000
  };
}

export function criarBanco(producao: boolean): Pool {
  return new Pool(producao ? configurarBancoProducao(process.env) : {
    connectionString: process.env.DATABASE_URL || undefined,
    host: process.env.PGHOST ?? "127.0.0.1",
    connectionTimeoutMillis: 3_000
  });
}
