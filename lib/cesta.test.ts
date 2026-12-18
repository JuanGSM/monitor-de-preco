import { describe, expect, it } from "vitest";
import { estimarFrete, melhorCupom, otimizarCesta, type Cupom, type Frete, type Oferta } from "./cesta";

const o = (id: number, categoria: string, loja: string, preco: number, unit = preco): Oferta => ({
  produtoId: id, categoria, loja, produto: `p${id}`, preco, precoUnitario: unit, link: "https://x.test",
});

describe("melhorCupom", () => {
  const cupons: Cupom[] = [
    { codigo: "FIXO15", tipo: "fixo", valor: 15, minimo: 120, teto: null },
    { codigo: "PCT10", tipo: "percentual", valor: 10, minimo: 100, teto: 12 },
  ];
  it("ignora cupom abaixo do mínimo", () => {
    expect(melhorCupom(90, cupons)).toEqual({ desconto: 0, cupom: null });
  });
  it("aplica percentual com teto", () => {
    expect(melhorCupom(110, cupons)).toEqual({ desconto: 11, cupom: "PCT10" });
    expect(melhorCupom(200, cupons)).toEqual({ desconto: 15, cupom: "FIXO15" });
  });
  it("cupom fixo nunca passa do subtotal", () => {
    expect(melhorCupom(10, [{ codigo: "F", tipo: "fixo", valor: 50, minimo: 0, teto: null }]).desconto).toBe(10);
  });
});

describe("estimarFrete", () => {
  it("é grátis a partir do limite", () => {
    const r: Frete = { padrao: 14.9, gratisAcima: 99 };
    expect(estimarFrete(98.99, r)).toBe(14.9);
    expect(estimarFrete(99, r)).toBe(0);
  });
  it("usa a regra padrão (19,90 / grátis acima de 99) sem cadastro", () => {
    expect(estimarFrete(50, undefined)).toBe(19.9);
    expect(estimarFrete(120, undefined)).toBe(0);
  });
});

describe("otimizarCesta", () => {
  it("devolve zeros sem ofertas", () => {
    expect(otimizarCesta([], {}, {}).total).toBe(0);
  });

  it("junta itens numa loja para ganhar frete grátis, mesmo que um item custe mais", () => {
    // Naive: A em loja X (R$ 40) e B em loja Y (R$ 45): dois fretes de 20 = 125.
    // Melhor: A e B na loja Y (40,5 + 45 = 85,5, frete grátis acima de 80) = 85,5.
    const ofertas = [
      o(1, "A", "X", 40, 40), o(2, "A", "Y", 40.5, 40.5),
      o(3, "B", "Y", 45, 45),
    ];
    const fretes = { X: { padrao: 20, gratisAcima: 80 }, Y: { padrao: 20, gratisAcima: 80 } };
    const r = otimizarCesta(ofertas, {}, fretes);
    expect(r.totalIngenuo).toBe(125);
    expect(r.total).toBe(85.5);
    expect(r.economia).toBe(39.5);
    expect(r.escolhas.map((e) => e.loja)).toEqual(["Y", "Y"]);
    expect(r.lojas).toHaveLength(1);
    expect(r.lojas[0].frete).toBe(0);
  });

  it("considera o cupom no total da loja", () => {
    const ofertas = [o(1, "A", "X", 100), o(2, "B", "X", 50)];
    const cupons = { X: [{ codigo: "C20", tipo: "fixo" as const, valor: 20, minimo: 120, teto: null }] };
    const r = otimizarCesta(ofertas, cupons, { X: { padrao: 10, gratisAcima: 1000 } });
    expect(r.lojas[0]).toMatchObject({ subtotal: 150, desconto: 20, cupom: "C20", frete: 10, total: 140 });
  });

  it("escolhe a oferta de menor preço unitário em cada loja", () => {
    const ofertas = [
      o(1, "A", "L1", 30, 10), // unitário 10: é a escolhida em L1
      o(2, "A", "L1", 20, 20),
      o(3, "A", "L2", 25, 12),
    ];
    const fretes = { L1: { padrao: 0, gratisAcima: 0 }, L2: { padrao: 0, gratisAcima: 0 } };
    const r = otimizarCesta(ofertas, {}, fretes);
    expect(r.escolhas).toHaveLength(1);
    // opções: p1 (L1, R$ 30, unitário 10) e p3 (L2, R$ 25, unitário 12); a ingênua é p1, a de menor total é p3
    expect(r.totalIngenuo).toBe(30);
    expect(r.escolhas[0].produtoId).toBe(3);
    expect(r.total).toBe(25);
  });

  it("com mais de 4000 combinações não faz busca completa, mas ainda melhora a ingênua", () => {
    // 8 categorias x 3 lojas = 6561 combinações. Nas categorias C0..C6 o menor unitário está em L1 (R$ 30);
    // em C7 o menor unitário está em L2 (R$ 30), mas L1 vende por R$ 31. L1 tem frete grátis acima de 100;
    // L2 cobra R$ 20 abaixo de 100. A ingênua paga 210 (L1) + 30 + 20 de frete = 260.
    // Trocar só C7 para L1 dá 241 com frete grátis, e a busca por melhorias encontra isso.
    const ofertas: Oferta[] = [];
    let id = 1;
    for (let c = 0; c < 8; c++) {
      if (c < 7) {
        ofertas.push(o(id++, `C${c}`, "L1", 30, 30), o(id++, `C${c}`, "L2", 33, 33), o(id++, `C${c}`, "L3", 40, 40));
      } else {
        ofertas.push(o(id++, `C${c}`, "L2", 30, 30), o(id++, `C${c}`, "L1", 31, 31), o(id++, `C${c}`, "L3", 40, 40));
      }
    }
    const fretes = { L1: { padrao: 20, gratisAcima: 100 }, L2: { padrao: 20, gratisAcima: 100 }, L3: { padrao: 20, gratisAcima: 100 } };
    const r = otimizarCesta(ofertas, {}, fretes);
    expect(r.forcaBruta).toBe(false);
    expect(r.categorias).toBe(8);
    expect(r.totalIngenuo).toBe(260);
    expect(r.total).toBe(241);
    expect(r.economia).toBe(19);
    expect(r.escolhas.every((e) => e.loja === "L1")).toBe(true);
  });

  it("sem ganho possível, mantém a ingênua", () => {
    const ofertas: Oferta[] = [];
    let id = 1;
    for (let c = 0; c < 8; c++) {
      for (const [loja, preco] of [["L1", 10], ["L2", 11], ["L3", 12]] as const) ofertas.push(o(id++, `C${c}`, loja, preco));
    }
    const fretes = { L1: { padrao: 0, gratisAcima: 0 }, L2: { padrao: 0, gratisAcima: 0 }, L3: { padrao: 0, gratisAcima: 0 } };
    const r = otimizarCesta(ofertas, {}, fretes);
    expect(r.forcaBruta).toBe(false);
    expect(r.economia).toBe(0);
    expect(r.escolhas.every((e) => e.loja === "L1")).toBe(true);
  });

  it("com poucas combinações faz a busca completa", () => {
    const ofertas = [o(1, "A", "L1", 10), o(2, "A", "L2", 11), o(3, "B", "L1", 10), o(4, "B", "L2", 11)];
    expect(otimizarCesta(ofertas, {}, {}).forcaBruta).toBe(true);
    expect(otimizarCesta(ofertas, {}, {}, 3).forcaBruta).toBe(false); // limite configurável
  });
});

describe("cupom de frete na cesta", () => {
  const cupons: Record<string, Cupom[]> = {
    A: [{ codigo: "FRETE20", tipo: "frete", valor: 20, minimo: 40, teto: null }],
  };
  const fretes: Record<string, Frete> = { A: { padrao: 15, gratisAcima: 200 } };
  it("abate o frete sem tocar no desconto da compra", () => {
    const r = otimizarCesta([o(1, "c1", "A", 50)], cupons, fretes);
    expect(r.lojas[0].desconto).toBe(0);
    expect(r.lojas[0].frete).toBe(0);
    expect(r.lojas[0].cupomFrete).toBe("FRETE20");
    expect(r.total).toBe(50);
  });
  it("não aplica abaixo do mínimo e não conta como cupom de compra", () => {
    expect(melhorCupom(100, cupons.A).cupom).toBeNull();
    const r = otimizarCesta([o(1, "c1", "A", 30)], cupons, fretes);
    expect(r.lojas[0].frete).toBe(15);
    expect(r.lojas[0].cupomFrete).toBeNull();
  });
});
