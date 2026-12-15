import { describe, expect, it } from "vitest";
import { lerCatalogoAntigo } from "./importar";
import { numeroBR, validarProduto } from "./validate";

const produto = (extra: Record<string, unknown> = {}) => ({
  ativo: true, categoria: "Fio Dental", marca: "Oral-B", produto: "Fio 50m", loja: "Amazon Brasil", tipo: "Unitario",
  qtd_unidades: 1, conteudo_quantidade: 50, conteudo_unidade: "un", preco_min_valido: 5, preco_max_valido: 30,
  preco_alvo_compra: 10, preco_teto_nao_comprar: 20, palavras_obrigatorias: ["oral"], palavras_proibidas: ["kit"],
  link: "https://www.amazon.com.br/s?k=fio", ...extra,
});

describe("numeroBR", () => {
  it("lê formatos brasileiros", () => {
    expect(numeroBR("12,50")).toBe(12.5);
    expect(numeroBR("1.299,90")).toBe(1299.9);
    expect(numeroBR("R$ 7,00")).toBe(7);
    expect(numeroBR("12.5")).toBe(12.5);
    expect(numeroBR("abc")).toBeNull();
  });
});

describe("validarProduto", () => {
  it("rejeita link que não é http(s) e faixa invertida", () => {
    const r = validarProduto((c) => ({ ...produto(), link: "javascript:alert(1)", preco_min_valido: 50, preco_max_valido: 10 } as Record<string, unknown>)[c]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erros)).toEqual(expect.arrayContaining(["link", "preco_max_valido"]));
  });
});

describe("lerCatalogoAntigo", () => {
  it("importa, ignora a Shopee e converte cupons e fretes", () => {
    const json = JSON.stringify({
      produtos: [produto(), produto({ loja: "Shopee", link: "https://shopee.com.br/x" }), produto({ link: "https://x.test/2", produto: "Outro" })],
      cupons: { Cobasi: [{ codigo: "COMPRA10", tipo: "percentual", valor: 10, minimo: 149 }], Shopee: [{ codigo: "S", tipo: "fixo", valor: 10, minimo: 0 }] },
      frete_regras: { Cobasi: { padrao: 16.9, gratis_acima: 149 }, Shopee: { padrao: 14.9, gratis_acima: 39 } },
    });
    const r = lerCatalogoAntigo(json);
    expect(r.produtos).toHaveLength(2);
    expect(r.ignoradosShopee).toBe(1);
    expect(r.cupons).toEqual([{ loja: "Cobasi", codigo: "COMPRA10", tipo: "percentual", valor: 10, minimo: 149, teto: null }]);
    expect(r.fretes).toEqual([{ loja: "Cobasi", frete_padrao: 16.9, gratis_acima: 149 }]);
  });
  it("reporta item inválido sem derrubar o resto e recusa arquivo errado", () => {
    const r = lerCatalogoAntigo(JSON.stringify({ produtos: [produto(), produto({ link: "ftp://x", produto: "" })] }));
    expect(r.produtos).toHaveLength(1);
    expect(r.invalidos).toHaveLength(1);
    expect(() => lerCatalogoAntigo("{")).toThrow();
    expect(() => lerCatalogoAntigo("{}")).toThrow();
  });
});
