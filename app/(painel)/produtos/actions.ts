"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { exigirSessao } from "@/lib/guard";
import { validarProduto, type ProdutoInput } from "@/lib/validate";

export interface FormState {
  erros?: Record<string, string>;
  mensagem?: string;
}

function campos(d: ProdutoInput) {
  const s = sql();
  return {
    ...d,
    palavras_obrigatorias: s.json(d.palavras_obrigatorias),
    palavras_proibidas: s.json(d.palavras_proibidas),
  };
}

export async function salvarProduto(_prev: FormState, formData: FormData): Promise<FormState> {
  await exigirSessao();
  const r = validarProduto((c) => formData.get(c));
  if (!r.ok) return { erros: r.erros, mensagem: "Corrija os campos marcados." };

  const idRaw = String(formData.get("id") ?? "");
  const id = idRaw ? Number(idRaw) : null;
  if (idRaw && (!Number.isInteger(id) || (id as number) < 1)) return { mensagem: "Produto inválido." };

  const s = sql();
  const v = campos(r.data);
  let destino: number;
  try {
    if (id) {
      const rows = await s`
        UPDATE produtos SET categoria = ${v.categoria}, marca = ${v.marca}, produto = ${v.produto}, loja = ${v.loja},
          tipo = ${v.tipo}, qtd_unidades = ${v.qtd_unidades}, conteudo_quantidade = ${v.conteudo_quantidade},
          conteudo_unidade = ${v.conteudo_unidade}, link = ${v.link}, preco_min_valido = ${v.preco_min_valido},
          preco_max_valido = ${v.preco_max_valido}, preco_alvo_compra = ${v.preco_alvo_compra},
          preco_teto_nao_comprar = ${v.preco_teto_nao_comprar}, palavras_obrigatorias = ${v.palavras_obrigatorias},
          palavras_proibidas = ${v.palavras_proibidas}, ativo = ${v.ativo}, atualizado_em = now()
        WHERE id = ${id} RETURNING id::int AS id`;
      if (rows.length === 0) return { mensagem: "Produto não encontrado." };
      destino = id;
    } else {
      const rows = await s`
        INSERT INTO produtos (categoria, marca, produto, loja, tipo, qtd_unidades, conteudo_quantidade, conteudo_unidade,
          link, preco_min_valido, preco_max_valido, preco_alvo_compra, preco_teto_nao_comprar,
          palavras_obrigatorias, palavras_proibidas, ativo)
        VALUES (${v.categoria}, ${v.marca}, ${v.produto}, ${v.loja}, ${v.tipo}, ${v.qtd_unidades}, ${v.conteudo_quantidade},
          ${v.conteudo_unidade}, ${v.link}, ${v.preco_min_valido}, ${v.preco_max_valido}, ${v.preco_alvo_compra},
          ${v.preco_teto_nao_comprar}, ${v.palavras_obrigatorias}, ${v.palavras_proibidas}, ${v.ativo})
        RETURNING id::int AS id`;
      destino = rows[0].id as number;
    }
  } catch (e) {
    if ((e as { code?: string }).code === "23505") {
      return { erros: { link: "Já existe um produto com esse link." }, mensagem: "Corrija os campos marcados." };
    }
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/produtos/${destino}`);
}

export async function alternarAtivo(formData: FormData): Promise<void> {
  await exigirSessao();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id < 1) return;
  await sql()`UPDATE produtos SET ativo = NOT ativo, atualizado_em = now() WHERE id = ${id}`;
  revalidatePath("/", "layout");
}

export async function excluirProduto(formData: FormData): Promise<void> {
  await exigirSessao();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id < 1) return;
  await sql()`DELETE FROM produtos WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/produtos");
}
