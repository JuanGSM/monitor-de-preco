// Otimizador de cesta: porte de optimize_basket / compute_best_coupon / estimate_store_shipping
// do coletor antigo. Função pura, sem acesso a banco.

export interface Oferta {
  produtoId: number;
  categoria: string;
  loja: string;
  produto: string;
  preco: number;
  precoUnitario: number;
  link: string;
}

export interface Cupom {
  codigo: string;
  tipo: "fixo" | "percentual" | "frete";
  valor: number;
  minimo: number;
  teto: number | null;
}

export interface Frete {
  padrao: number;
  gratisAcima: number;
}

export interface LojaDaCesta {
  loja: string;
  itens: Oferta[];
  subtotal: number;
  desconto: number;
  cupom: string | null;
  /** Cupom de frete aplicado, quando ele abateu algo do frete. */
  cupomFrete: string | null;
  frete: number;
  total: number;
}

export interface ResultadoCesta {
  escolhas: Oferta[];
  lojas: LojaDaCesta[];
  total: number;
  totalIngenuo: number;
  economia: number;
  categorias: number;
  /** true: testou todas as combinações; false: partiu da ingênua e melhorou uma categoria por vez. */
  forcaBruta: boolean;
}

export const MAX_COMBINACOES = 4000;
export const FRETE_PADRAO_SEM_REGRA: Frete = { padrao: 19.9, gratisAcima: 99 };

const arred = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function melhorCupom(subtotal: number, cupons: Cupom[]): { desconto: number; cupom: string | null } {
  let desconto = 0;
  let cupom: string | null = null;
  for (const c of cupons) {
    if (c.tipo === "frete" || subtotal < c.minimo) continue;
    let d = c.tipo === "percentual" ? arred((subtotal * c.valor) / 100) : Math.min(subtotal, c.valor);
    if (c.tipo === "percentual" && c.teto !== null) d = Math.min(d, c.teto);
    if (d > desconto) {
      desconto = d;
      cupom = c.codigo;
    }
  }
  return { desconto, cupom };
}

/** Maior abatimento de frete entre os cupons de frete cujo mínimo foi atingido. */
export function melhorCupomFrete(subtotal: number, cupons: Cupom[]): { desconto: number; cupom: string | null } {
  let desconto = 0;
  let cupom: string | null = null;
  for (const c of cupons) {
    if (c.tipo !== "frete" || subtotal < c.minimo) continue;
    if (c.valor > desconto) {
      desconto = c.valor;
      cupom = c.codigo;
    }
  }
  return { desconto, cupom };
}

export function estimarFrete(subtotal: number, regra: Frete | undefined): number {
  const r = regra ?? FRETE_PADRAO_SEM_REGRA;
  return subtotal >= r.gratisAcima ? 0 : arred(r.padrao);
}

export function otimizarCesta(
  ofertas: Oferta[],
  cupons: Record<string, Cupom[]>,
  fretes: Record<string, Frete>,
  maxCombinacoes = MAX_COMBINACOES,
): ResultadoCesta {
  // melhor oferta por categoria e loja (menor preço unitário)
  const porCategoria = new Map<string, Map<string, Oferta>>();
  for (const o of ofertas) {
    if (!(o.preco > 0)) continue;
    const lojas = porCategoria.get(o.categoria) ?? new Map<string, Oferta>();
    const atual = lojas.get(o.loja);
    if (!atual || o.precoUnitario < atual.precoUnitario) lojas.set(o.loja, o);
    porCategoria.set(o.categoria, lojas);
  }

  const categorias = [...porCategoria.keys()].sort();
  const opcoes: Oferta[][] = categorias.map((c) =>
    [...porCategoria.get(c)!.values()].sort((a, b) => a.precoUnitario - b.precoUnitario).slice(0, 3),
  );

  if (opcoes.length === 0) {
    return { escolhas: [], lojas: [], total: 0, totalIngenuo: 0, economia: 0, categorias: 0, forcaBruta: false };
  }

  const avaliar = (combo: Oferta[]): { total: number; lojas: LojaDaCesta[] } => {
    const grupos = new Map<string, Oferta[]>();
    for (const o of combo) grupos.set(o.loja, [...(grupos.get(o.loja) ?? []), o]);
    const lojas: LojaDaCesta[] = [];
    let total = 0;
    for (const [loja, itens] of grupos) {
      const subtotal = arred(itens.reduce((s, i) => s + i.preco, 0));
      const { desconto, cupom } = melhorCupom(subtotal, cupons[loja] ?? []);
      const freteBase = estimarFrete(subtotal, fretes[loja]);
      const cf = melhorCupomFrete(subtotal, cupons[loja] ?? []);
      const frete = arred(Math.max(0, freteBase - cf.desconto));
      const cupomFrete = freteBase > 0 && cf.desconto > 0 ? cf.cupom : null;
      const t = arred(Math.max(0, subtotal - desconto) + frete);
      total = arred(total + t);
      lojas.push({ loja, itens, subtotal, desconto, cupom, cupomFrete, frete, total: t });
    }
    lojas.sort((a, b) => b.total - a.total);
    return { total, lojas };
  };

  const ingenuo = opcoes.map((o) => o[0]);
  const resIngenuo = avaliar(ingenuo);
  let melhor = { combo: ingenuo, ...resIngenuo };

  const combinacoes = opcoes.reduce((acc, o) => acc * o.length, 1);
  const forcaBruta = combinacoes <= maxCombinacoes;
  if (forcaBruta) {
    const atual: Oferta[] = [];
    const visitar = (i: number) => {
      if (i === opcoes.length) {
        const r = avaliar(atual);
        if (r.total < melhor.total) melhor = { combo: [...atual], ...r };
        return;
      }
      for (const o of opcoes[i]) {
        atual.push(o);
        visitar(i + 1);
        atual.pop();
      }
    };
    visitar(0);
  }

  if (!forcaBruta) {
    // Combinações demais (o coletor antigo parava aqui e devolvia a ingênua).
    // Melhoria sucessiva: troca a escolha de uma categoria por vez enquanto o total cair.
    for (let volta = 0; volta < 20; volta++) {
      let melhorou = false;
      for (let i = 0; i < opcoes.length; i++) {
        for (const opt of opcoes[i]) {
          if (opt === melhor.combo[i]) continue;
          const cand = [...melhor.combo];
          cand[i] = opt;
          const r = avaliar(cand);
          if (r.total < melhor.total) {
            melhor = { combo: cand, ...r };
            melhorou = true;
          }
        }
      }
      if (!melhorou) break;
    }
  }

  return {
    escolhas: melhor.combo,
    lojas: melhor.lojas,
    total: melhor.total,
    totalIngenuo: resIngenuo.total,
    economia: Math.max(0, arred(resIngenuo.total - melhor.total)),
    categorias: categorias.length,
    forcaBruta,
  };
}
