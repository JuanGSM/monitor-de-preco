import { validarProduto, numeroBR, type ProdutoInput } from "./validate";

export interface CupomImport {
  loja: string;
  codigo: string;
  tipo: "fixo" | "percentual" | "frete";
  valor: number;
  minimo: number;
  teto: number | null;
}
export interface FreteImport {
  loja: string;
  frete_padrao: number;
  gratis_acima: number;
}
export interface CatalogoImportado {
  produtos: ProdutoInput[];
  cupons: CupomImport[];
  fretes: FreteImport[];
  ignoradosShopee: number;
  invalidos: { indice: number; produto: string; erros: string }[];
}

const LOJAS_IGNORADAS = new Set(["shopee"]);
const ignorada = (loja: unknown) => LOJAS_IGNORADAS.has(String(loja ?? "").trim().toLowerCase());
const eObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Converte o produtos_config.json antigo (monitor_precos_v2.py) para o formato do banco. */
export function lerCatalogoAntigo(texto: string): CatalogoImportado {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo não é um JSON válido.");
  }
  if (!eObjeto(json) || !Array.isArray(json.produtos)) {
    throw new Error('O arquivo não tem a lista "produtos". Use o produtos_config.json do coletor antigo.');
  }

  const out: CatalogoImportado = { produtos: [], cupons: [], fretes: [], ignoradosShopee: 0, invalidos: [] };
  const vistos = new Set<string>();

  json.produtos.forEach((p: unknown, indice: number) => {
    if (!eObjeto(p)) {
      out.invalidos.push({ indice, produto: "?", erros: "Item não é um objeto." });
      return;
    }
    if (ignorada(p.loja)) {
      out.ignoradosShopee++;
      return;
    }
    const r = validarProduto((c) => (c === "ativo" ? (p.ativo ?? true) : p[c]));
    if (!r.ok) {
      out.invalidos.push({ indice, produto: String(p.produto ?? "?").slice(0, 60), erros: Object.values(r.erros).join(" ") });
      return;
    }
    if (vistos.has(r.data.link)) return; // link duplicado no arquivo: mantém o primeiro
    vistos.add(r.data.link);
    out.produtos.push(r.data);
  });

  if (eObjeto(json.cupons)) {
    for (const [loja, lista] of Object.entries(json.cupons)) {
      if (ignorada(loja) || !Array.isArray(lista)) continue;
      for (const c of lista) {
        if (!eObjeto(c)) continue;
        const valor = numeroBR(c.valor);
        const tipo = c.tipo === "percentual" || c.tipo === "fixo" || c.tipo === "frete" ? c.tipo : null;
        const codigo = String(c.codigo ?? "").trim().slice(0, 40);
        if (!tipo || !codigo || valor === null || valor <= 0) continue;
        const teto = numeroBR(c.teto ?? c.teto_brl);
        out.cupons.push({ loja: loja.trim().slice(0, 80), codigo, tipo, valor, minimo: Math.max(0, numeroBR(c.minimo) ?? 0), teto: teto && teto > 0 ? teto : null });
      }
    }
  }

  const regras = json.frete_regras ?? json.fretes;
  if (eObjeto(regras)) {
    for (const [loja, r] of Object.entries(regras)) {
      if (ignorada(loja) || !eObjeto(r)) continue;
      const padrao = numeroBR(r.padrao);
      const gratis = numeroBR(r.gratis_acima);
      if (padrao === null || gratis === null || padrao < 0 || gratis < 0) continue;
      out.fretes.push({ loja: loja.trim().slice(0, 80), frete_padrao: padrao, gratis_acima: gratis });
    }
  }
  return out;
}
