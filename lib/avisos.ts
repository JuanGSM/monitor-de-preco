// Avisos de frete grátis e cupons por oferta. Funções puras, sem acesso a banco.
import type { CupomRow, FreteRow } from "./types";

export interface AvisosOferta {
  /** O preço da oferta já atinge o mínimo de frete grátis da loja. */
  freteGratis: boolean;
  /** Quanto falta para o frete grátis (só quando ainda não atingiu e a regra existe). */
  faltaParaFreteGratis: number | null;
  /** Cupons de compra (fixo ou percentual) que valem para este preço, com o desconto estimado. */
  cuponsCompra: { codigo: string; desconto: number; descricao: string }[];
  /** Cupons de frete que valem para este preço. */
  cuponsFrete: { codigo: string; abatimento: number }[];
}

const arred = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface RegrasPorLoja {
  fretes: Map<string, FreteRow>;
  cupons: Map<string, CupomRow[]>;
}

export function indexarRegras(fretes: FreteRow[], cupons: CupomRow[]): RegrasPorLoja {
  const f = new Map(fretes.map((r) => [r.loja, r]));
  const c = new Map<string, CupomRow[]>();
  for (const cp of cupons) {
    if (!cp.ativo) continue;
    c.set(cp.loja, [...(c.get(cp.loja) ?? []), cp]);
  }
  return { fretes: f, cupons: c };
}

/** Compara o preço da oferta com as regras de frete e cupons da loja (só cadastros do usuário). */
export function avisosDaOferta(loja: string, preco: number | null, regras: RegrasPorLoja): AvisosOferta {
  const vazio: AvisosOferta = { freteGratis: false, faltaParaFreteGratis: null, cuponsCompra: [], cuponsFrete: [] };
  if (preco === null || !(preco > 0)) return vazio;

  const regra = regras.fretes.get(loja);
  const freteGratis = regra !== undefined && regra.gratis_acima > 0 && preco >= regra.gratis_acima;
  const faltaParaFreteGratis =
    regra !== undefined && regra.gratis_acima > 0 && preco < regra.gratis_acima ? arred(regra.gratis_acima - preco) : null;

  const cuponsCompra: AvisosOferta["cuponsCompra"] = [];
  const cuponsFrete: AvisosOferta["cuponsFrete"] = [];
  for (const c of regras.cupons.get(loja) ?? []) {
    if (preco < c.minimo) continue;
    if (c.tipo === "frete") {
      cuponsFrete.push({ codigo: c.codigo, abatimento: c.valor });
      continue;
    }
    let d = c.tipo === "percentual" ? arred((preco * c.valor) / 100) : Math.min(preco, c.valor);
    if (c.tipo === "percentual" && c.teto !== null) d = Math.min(d, c.teto);
    cuponsCompra.push({ codigo: c.codigo, desconto: d, descricao: c.tipo === "percentual" ? `${c.valor}%` : "valor fixo" });
  }
  cuponsCompra.sort((a, b) => b.desconto - a.desconto);
  return { freteGratis, faltaParaFreteGratis, cuponsCompra, cuponsFrete };
}

export function temAviso(a: AvisosOferta): boolean {
  return a.freteGratis || a.cuponsCompra.length > 0 || a.cuponsFrete.length > 0;
}
