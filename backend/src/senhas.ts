import { Algorithm, hash, verify } from "@node-rs/argon2";

export function gerarHashSenha(senha: string): Promise<string> {
  return hash(senha, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19 * 1024,
    timeCost: 2,
    parallelism: 1
  });
}

export async function verificarSenha(hashArmazenado: string, senha: string): Promise<boolean> {
  try {
    return await verify(hashArmazenado, senha);
  } catch {
    return false;
  }
}
