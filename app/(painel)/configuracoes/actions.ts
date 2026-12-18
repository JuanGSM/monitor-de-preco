"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { exigirSessao } from "@/lib/guard";
import { lerCatalogoAntigo } from "@/lib/importar";
import { numeroBR } from "@/lib/validate";

export interface ImportState {
  ok?: boolean;
  erro?: string;
  resumo?: {
    novos: number; atualizados: number; cupons: number; fretes: number; ignoradosShopee: number;
    invalidos: { indice: number; produto: string; erros: string }[];
  };
}

const MAX_BYTES = 2_000_000;

export async function importarCatalogo(_prev: ImportState, formData: FormData): Promise<ImportState> {
  await exigirSessao();
  const texto = String(formData.get("conteudo") ?? "");
  if (!texto.trim()) return { erro: "Escolha o arquivo produtos_config.json." };
  if (texto.length > MAX_BYTES) return { erro: "Arquivo grande demais (limite de 2 MB)." };

  let cat;
  try {
    cat = lerCatalogoAntigo(texto);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Não foi possível ler o arquivo." };
  }

  const s = sql();
  let novos = 0;
  let atualizados = 0;
  await s.begin(async (tx) => {
    for (const p of cat.produtos) {
      const rows = await tx`
        INSERT INTO produtos (categoria, marca, produto, loja, tipo, qtd_unidades, conteudo_quantidade, conteudo_unidade,
          link, preco_min_valido, preco_max_valido, preco_alvo_compra, preco_teto_nao_comprar,
          palavras_obrigatorias, palavras_proibidas, ativo)
        VALUES (${p.categoria}, ${p.marca}, ${p.produto}, ${p.loja}, ${p.tipo}, ${p.qtd_unidades}, ${p.conteudo_quantidade},
          ${p.conteudo_unidade}, ${p.link}, ${p.preco_min_valido}, ${p.preco_max_valido}, ${p.preco_alvo_compra},
          ${p.preco_teto_nao_comprar}, ${tx.json(p.palavras_obrigatorias)}, ${tx.json(p.palavras_proibidas)}, ${p.ativo})
        ON CONFLICT (link) DO UPDATE SET
          categoria = EXCLUDED.categoria, marca = EXCLUDED.marca, produto = EXCLUDED.produto, loja = EXCLUDED.loja,
          tipo = EXCLUDED.tipo, qtd_unidades = EXCLUDED.qtd_unidades, conteudo_quantidade = EXCLUDED.conteudo_quantidade,
          conteudo_unidade = EXCLUDED.conteudo_unidade, preco_min_valido = EXCLUDED.preco_min_valido,
          preco_max_valido = EXCLUDED.preco_max_valido, preco_alvo_compra = EXCLUDED.preco_alvo_compra,
          preco_teto_nao_comprar = EXCLUDED.preco_teto_nao_comprar, palavras_obrigatorias = EXCLUDED.palavras_obrigatorias,
          palavras_proibidas = EXCLUDED.palavras_proibidas, ativo = EXCLUDED.ativo, atualizado_em = now()
        RETURNING (xmax = 0) AS inserido`;
      if (rows[0].inserido) novos++;
      else atualizados++;
    }
    for (const c of cat.cupons) {
      await tx`
        INSERT INTO cupons (loja, codigo, tipo, valor, minimo, teto)
        VALUES (${c.loja}, ${c.codigo}, ${c.tipo}, ${c.valor}, ${c.minimo}, ${c.teto})
        ON CONFLICT (loja, codigo) DO UPDATE SET tipo = EXCLUDED.tipo, valor = EXCLUDED.valor,
          minimo = EXCLUDED.minimo, teto = EXCLUDED.teto`;
    }
    for (const f of cat.fretes) {
      await tx`
        INSERT INTO fretes (loja, frete_padrao, gratis_acima) VALUES (${f.loja}, ${f.frete_padrao}, ${f.gratis_acima})
        ON CONFLICT (loja) DO UPDATE SET frete_padrao = EXCLUDED.frete_padrao, gratis_acima = EXCLUDED.gratis_acima`;
    }
  });

  revalidatePath("/", "layout");
  return {
    ok: true,
    resumo: {
      novos, atualizados, cupons: cat.cupons.length, fretes: cat.fretes.length,
      ignoradosShopee: cat.ignoradosShopee, invalidos: cat.invalidos,
    },
  };
}

export interface SimplesState {
  erro?: string;
  ok?: boolean;
}

export async function salvarCupom(_prev: SimplesState, formData: FormData): Promise<SimplesState> {
  await exigirSessao();
  const loja = String(formData.get("loja") ?? "").trim();
  const codigo = String(formData.get("codigo") ?? "").trim();
  const tipo = String(formData.get("tipo") ?? "");
  const valor = numeroBR(formData.get("valor"));
  const minimo = numeroBR(formData.get("minimo") || 0);
  const tetoRaw = String(formData.get("teto") ?? "").trim();
  const teto = tetoRaw ? numeroBR(tetoRaw) : null;
  if (!loja || loja.length > 80) return { erro: "Informe a loja." };
  if (!codigo || codigo.length > 40) return { erro: "Informe o código do cupom." };
  if (tipo !== "fixo" && tipo !== "percentual" && tipo !== "frete") return { erro: "Escolha o tipo do cupom." };
  if (valor === null || valor <= 0 || (tipo === "percentual" && valor > 100)) return { erro: "Valor inválido." };
  if (minimo === null || minimo < 0) return { erro: "Mínimo inválido." };
  if (tetoRaw && (teto === null || teto <= 0)) return { erro: "Teto inválido." };
  await sql()`
    INSERT INTO cupons (loja, codigo, tipo, valor, minimo, teto) VALUES (${loja}, ${codigo}, ${tipo}, ${valor}, ${minimo}, ${teto})
    ON CONFLICT (loja, codigo) DO UPDATE SET tipo = EXCLUDED.tipo, valor = EXCLUDED.valor, minimo = EXCLUDED.minimo,
      teto = EXCLUDED.teto, ativo = TRUE`;
  revalidatePath("/configuracoes");
  revalidatePath("/cesta");
  return { ok: true };
}

export async function removerCupom(formData: FormData): Promise<void> {
  await exigirSessao();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id < 1) return;
  await sql()`DELETE FROM cupons WHERE id = ${id}`;
  revalidatePath("/configuracoes");
  revalidatePath("/cesta");
}

export async function alternarCupom(formData: FormData): Promise<void> {
  await exigirSessao();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id < 1) return;
  await sql()`UPDATE cupons SET ativo = NOT ativo WHERE id = ${id}`;
  revalidatePath("/configuracoes");
  revalidatePath("/cesta");
}

export async function salvarFrete(_prev: SimplesState, formData: FormData): Promise<SimplesState> {
  await exigirSessao();
  const loja = String(formData.get("loja") ?? "").trim();
  const padrao = numeroBR(formData.get("frete_padrao"));
  const gratis = numeroBR(formData.get("gratis_acima"));
  if (!loja || loja.length > 80) return { erro: "Informe a loja." };
  if (padrao === null || padrao < 0) return { erro: "Frete padrão inválido." };
  if (gratis === null || gratis < 0) return { erro: "Valor do frete grátis inválido." };
  await sql()`
    INSERT INTO fretes (loja, frete_padrao, gratis_acima) VALUES (${loja}, ${padrao}, ${gratis})
    ON CONFLICT (loja) DO UPDATE SET frete_padrao = EXCLUDED.frete_padrao, gratis_acima = EXCLUDED.gratis_acima`;
  revalidatePath("/configuracoes");
  revalidatePath("/cesta");
  return { ok: true };
}

export async function removerFrete(formData: FormData): Promise<void> {
  await exigirSessao();
  const loja = String(formData.get("loja") ?? "");
  if (!loja) return;
  await sql()`DELETE FROM fretes WHERE loja = ${loja}`;
  revalidatePath("/configuracoes");
  revalidatePath("/cesta");
}
