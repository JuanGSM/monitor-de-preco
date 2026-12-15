import { describe, expect, it } from "vitest";
import { criarSessao, senhaConfere, sessaoValida } from "./auth";

describe("sessão assinada", () => {
  const segredo = "segredo-de-teste";
  it("aceita um token recém-criado", async () => {
    expect(await sessaoValida(await criarSessao(segredo), segredo)).toBe(true);
  });
  it("rejeita segredo diferente, token adulterado, expirado e vazio", async () => {
    const t = await criarSessao(segredo);
    expect(await sessaoValida(t, "outro")).toBe(false);
    const [v, exp, sig] = t.split(".");
    expect(await sessaoValida(`${v}.${Number(exp) + 100}.${sig}`, segredo)).toBe(false);
    expect(await sessaoValida(t, segredo, Date.now() + 31 * 24 * 3600 * 1000)).toBe(false);
    expect(await sessaoValida(undefined, segredo)).toBe(false);
    expect(await sessaoValida(t, undefined)).toBe(false);
    expect(await sessaoValida("lixo", segredo)).toBe(false);
  });
  it("compara a senha", async () => {
    expect(await senhaConfere("abc", "abc")).toBe(true);
    expect(await senhaConfere("abd", "abc")).toBe(false);
    expect(await senhaConfere("abc", undefined)).toBe(false);
  });
});
