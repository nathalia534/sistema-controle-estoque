export const inteiroMaximoPostgres = 2_147_483_647;

export function inteiroNaoNegativo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor)
    && valor >= 0 && valor <= inteiroMaximoPostgres;
}
