import { describe, expect, it } from "vitest";
import { avisosDaOferta, indexarRegras, temAviso } from "./avisos";
import type { CupomRow, FreteRow } from "./types";

const fretes: FreteRow[] = [{ loja: "Amazon", frete_padrao: 14.9, gratis_acima: 99 }];
const cupom = (p: Partial<CupomRow>): CupomRow => ({
  id: 1, loja: "Amazon", codigo: "X", tipo: "fixo", valor: 10, minimo: 0, teto: null, ativo: true, ...p,
});

describe("avisosDaOferta", () => {
  it("avisa frete grátis quando o preço atinge o mínimo", () => {
    const r = indexarRegras(fretes, []);
    expect(avisosDaOferta("Amazon", 99, r).freteGratis).toBe(true);
    expect(avisosDaOferta("Amazon", 120, r).faltaParaFreteGratis).toBeNull();
  });
  it("informa quanto falta quando ainda não atingiu", () => {
    const a = avisosDaOferta("Amazon", 60.5, indexarRegras(fretes, []));
    expect(a.freteGratis).toBe(false);
    expect(a.faltaParaFreteGratis).toBe(38.5);
    expect(temAviso(a)).toBe(false);
  });
  it("sem regra de frete cadastrada não inventa aviso", () => {
    const a = avisosDaOferta("Petz", 500, indexarRegras(fretes, []));
    expect(a).toEqual({ freteGratis: false, faltaParaFreteGratis: null, cuponsCompra: [], cuponsFrete: [] });
  });
  it("lista cupons de compra aplicáveis com o desconto estimado, do maior para o menor", () => {
    const r = indexarRegras([], [
      cupom({ codigo: "PCT10", tipo: "percentual", valor: 10, minimo: 50, teto: 5 }),
      cupom({ id: 2, codigo: "FIXO8", tipo: "fixo", valor: 8 }),
      cupom({ id: 3, codigo: "ALTO", tipo: "fixo", valor: 30, minimo: 200 }),
    ]);
    const a = avisosDaOferta("Amazon", 80, r);
    expect(a.cuponsCompra.map((c) => [c.codigo, c.desconto])).toEqual([["FIXO8", 8], ["PCT10", 5]]);
  });
  it("separa cupom de frete e respeita o mínimo", () => {
    const r = indexarRegras([], [cupom({ codigo: "FRETE", tipo: "frete", valor: 15, minimo: 70 })]);
    expect(avisosDaOferta("Amazon", 60, r).cuponsFrete).toEqual([]);
    const a = avisosDaOferta("Amazon", 80, r);
    expect(a.cuponsFrete).toEqual([{ codigo: "FRETE", abatimento: 15 }]);
    expect(a.cuponsCompra).toEqual([]);
    expect(temAviso(a)).toBe(true);
  });
  it("ignora cupons desativados e preço inválido", () => {
    const r = indexarRegras(fretes, [cupom({ ativo: false })]);
    expect(avisosDaOferta("Amazon", 80, r).cuponsCompra).toEqual([]);
    expect(avisosDaOferta("Amazon", null, r).freteGratis).toBe(false);
  });
});
