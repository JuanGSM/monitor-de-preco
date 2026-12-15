export interface ProdutoInput {
  categoria: string;
  marca: string;
  produto: string;
  loja: string;
  tipo: "Unitario" | "Kit";
  qtd_unidades: number;
  conteudo_quantidade: number;
  conteudo_unidade: "un" | "kg" | "g" | "ml" | "l";
  link: string;
  preco_min_valido: number;
  preco_max_valido: number | null;
  preco_alvo_compra: number | null;
  preco_teto_nao_comprar: number | null;
  palavras_obrigatorias: string[];
  palavras_proibidas: string[];
  ativo: boolean;
}

export type Resultado<T> = { ok: true; data: T } | { ok: false; erros: Record<string, string> };

const UNIDADES = ["un", "kg", "g", "ml", "l"] as const;
const TIPOS = ["Unitario", "Kit"] as const;

/** Aceita "12,50", "1.299,90" e "12.5". */
export function numeroBR(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  let s = String(raw).trim().replace(/^R\$\s*/i, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function listaDePalavras(raw: unknown): string[] {
  const itens = Array.isArray(raw) ? raw.map(String) : String(raw ?? "").split(",");
  const vistos = new Set<string>();
  const out: string[] = [];
  for (const i of itens) {
    const t = i.trim().slice(0, 80);
    if (t && !vistos.has(t.toLowerCase())) {
      vistos.add(t.toLowerCase());
      out.push(t);
    }
  }
  return out.slice(0, 30);
}

export function linkHttp(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Valida um produto vindo de formulário (strings) ou do JSON antigo (valores tipados). */
export function validarProduto(get: (campo: string) => unknown): Resultado<ProdutoInput> {
  const erros: Record<string, string> = {};
  const texto = (campo: string, max: number, obrigatorio = true): string => {
    const v = String(get(campo) ?? "").trim();
    if (obrigatorio && !v) erros[campo] = "Obrigatório.";
    if (v.length > max) erros[campo] = `No máximo ${max} caracteres.`;
    return v;
  };
  const opcional = (campo: string): number | null => {
    const raw = get(campo);
    if (raw === null || raw === undefined || String(raw).trim() === "") return null;
    const n = numeroBR(raw);
    if (n === null || n <= 0) {
      erros[campo] = "Informe um valor maior que zero.";
      return null;
    }
    return n;
  };

  const categoria = texto("categoria", 120);
  const marca = texto("marca", 80, false);
  const produto = texto("produto", 300);
  const loja = texto("loja", 80);

  const tipoRaw = String(get("tipo") ?? "Unitario");
  const tipo = (TIPOS as readonly string[]).includes(tipoRaw) ? (tipoRaw as ProdutoInput["tipo"]) : null;
  if (!tipo) erros.tipo = "Escolha Unitario ou Kit.";

  const qtdRaw = numeroBR(get("qtd_unidades") ?? 1);
  if (qtdRaw === null || !Number.isInteger(qtdRaw) || qtdRaw < 1 || qtdRaw > 1000) erros.qtd_unidades = "Inteiro entre 1 e 1000.";

  const contQ = numeroBR(get("conteudo_quantidade") ?? 1);
  if (contQ === null || contQ <= 0) erros.conteudo_quantidade = "Informe um valor maior que zero.";

  const unRaw = String(get("conteudo_unidade") ?? "un");
  const unidade = (UNIDADES as readonly string[]).includes(unRaw) ? (unRaw as ProdutoInput["conteudo_unidade"]) : null;
  if (!unidade) erros.conteudo_unidade = "Use un, kg, g, ml ou l.";

  const linkRaw = String(get("link") ?? "").trim();
  const link = linkRaw ? linkHttp(linkRaw) : null;
  if (!link) erros.link = "Informe um link http(s) válido.";
  else if (link.length > 1000) erros.link = "Link muito longo.";

  const min = numeroBR(get("preco_min_valido") ?? 1);
  if (min === null || min <= 0) erros.preco_min_valido = "Informe um valor maior que zero.";
  const max = opcional("preco_max_valido");
  if (min !== null && max !== null && max < min) erros.preco_max_valido = "Precisa ser maior ou igual ao mínimo.";
  const alvo = opcional("preco_alvo_compra");
  const teto = opcional("preco_teto_nao_comprar");
  if (alvo !== null && teto !== null && alvo > teto) erros.preco_alvo_compra = "A meta deve ser menor ou igual ao teto.";

  const ativoRaw = get("ativo");
  const ativo = ativoRaw === true || ativoRaw === "on" || ativoRaw === "true" || ativoRaw === "1";

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return {
    ok: true,
    data: {
      categoria,
      marca,
      produto,
      loja,
      tipo: tipo!,
      qtd_unidades: qtdRaw!,
      conteudo_quantidade: contQ!,
      conteudo_unidade: unidade!,
      link: link!,
      preco_min_valido: min!,
      preco_max_valido: max,
      preco_alvo_compra: alvo,
      preco_teto_nao_comprar: teto,
      palavras_obrigatorias: listaDePalavras(get("palavras_obrigatorias")),
      palavras_proibidas: listaDePalavras(get("palavras_proibidas")),
      ativo,
    },
  };
}
