"use client";

import { useActionState } from "react";
import { salvarProduto, type FormState } from "@/app/(painel)/produtos/actions";
import type { Produto } from "@/lib/types";

const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base";

function Campo({
  nome, rotulo, erro, dica, children,
}: { nome: string; rotulo: string; erro?: string; dica?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={nome} className="mb-1 block text-sm font-medium text-slate-700">{rotulo}</label>
      {children}
      {dica && !erro && <p className="mt-1 text-xs text-slate-600">{dica}</p>}
      {erro && <p id={`${nome}-erro`} role="alert" className="mt-1 text-xs font-medium text-red-700">{erro}</p>}
    </div>
  );
}

export default function ProdutoForm({ produto }: { produto?: Produto }) {
  const [state, action, pendente] = useActionState<FormState, FormData>(salvarProduto, {});
  const e = state.erros ?? {};
  const p = produto;
  const props = (nome: string) => ({ id: nome, name: nome, "aria-invalid": e[nome] ? true : undefined, "aria-describedby": e[nome] ? `${nome}-erro` : undefined });

  return (
    <form action={action} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {p && <input type="hidden" name="id" value={p.id} />}
      {state.mensagem && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{state.mensagem}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nome="produto" rotulo="Produto" erro={e.produto}>
          <input {...props("produto")} defaultValue={p?.produto} required maxLength={300} className={input} />
        </Campo>
        <Campo nome="marca" rotulo="Marca" erro={e.marca}>
          <input {...props("marca")} defaultValue={p?.marca} maxLength={80} className={input} />
        </Campo>
        <Campo nome="categoria" rotulo="Categoria" erro={e.categoria} dica="Itens da mesma categoria competem entre si na cesta.">
          <input {...props("categoria")} defaultValue={p?.categoria} required maxLength={120} className={input} />
        </Campo>
        <Campo nome="loja" rotulo="Loja" erro={e.loja}>
          <input {...props("loja")} defaultValue={p?.loja} required maxLength={80} className={input} />
        </Campo>
      </div>

      <Campo nome="link" rotulo="Link da busca ou da página do produto" erro={e.link}>
        <input {...props("link")} type="url" defaultValue={p?.link} required className={input} />
      </Campo>

      <div className="grid gap-4 sm:grid-cols-4">
        <Campo nome="tipo" rotulo="Tipo" erro={e.tipo}>
          <select {...props("tipo")} defaultValue={p?.tipo ?? "Unitario"} className={input}>
            <option value="Unitario">Unitário</option>
            <option value="Kit">Kit</option>
          </select>
        </Campo>
        <Campo nome="qtd_unidades" rotulo="Unidades no pacote" erro={e.qtd_unidades}>
          <input {...props("qtd_unidades")} type="number" min={1} step={1} defaultValue={p?.qtd_unidades ?? 1} className={input} />
        </Campo>
        <Campo nome="conteudo_quantidade" rotulo="Conteúdo" erro={e.conteudo_quantidade}>
          <input {...props("conteudo_quantidade")} inputMode="decimal" defaultValue={p?.conteudo_quantidade ?? 1} className={input} />
        </Campo>
        <Campo nome="conteudo_unidade" rotulo="Medida" erro={e.conteudo_unidade}>
          <select {...props("conteudo_unidade")} defaultValue={p?.conteudo_unidade ?? "un"} className={input}>
            {["un", "kg", "g", "ml", "l"].map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </Campo>
      </div>

      <fieldset className="rounded-lg border border-slate-200 p-3">
        <legend className="px-1 text-sm font-semibold text-slate-700">Preços (R$)</legend>
        <div className="grid gap-4 sm:grid-cols-4">
          <Campo nome="preco_min_valido" rotulo="Mínimo válido" erro={e.preco_min_valido} dica="Abaixo disso a leitura é descartada.">
            <input {...props("preco_min_valido")} inputMode="decimal" defaultValue={p?.preco_min_valido ?? 1} required className={input} />
          </Campo>
          <Campo nome="preco_max_valido" rotulo="Máximo válido" erro={e.preco_max_valido}>
            <input {...props("preco_max_valido")} inputMode="decimal" defaultValue={p?.preco_max_valido ?? ""} className={input} />
          </Campo>
          <Campo nome="preco_alvo_compra" rotulo="Meta de compra" erro={e.preco_alvo_compra} dica="Neste preço ou menos: comprar.">
            <input {...props("preco_alvo_compra")} inputMode="decimal" defaultValue={p?.preco_alvo_compra ?? ""} className={input} />
          </Campo>
          <Campo nome="preco_teto_nao_comprar" rotulo="Teto (evitar)" erro={e.preco_teto_nao_comprar} dica="Neste preço ou mais: evitar.">
            <input {...props("preco_teto_nao_comprar")} inputMode="decimal" defaultValue={p?.preco_teto_nao_comprar ?? ""} className={input} />
          </Campo>
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo nome="palavras_obrigatorias" rotulo="Palavras obrigatórias no título" erro={e.palavras_obrigatorias} dica="Separe por vírgula. Ex.: clear, 400ml">
          <input {...props("palavras_obrigatorias")} defaultValue={p?.palavras_obrigatorias.join(", ")} className={input} />
        </Campo>
        <Campo nome="palavras_proibidas" rotulo="Palavras proibidas no título" erro={e.palavras_proibidas} dica="Separe por vírgula. Ex.: 200ml, kit">
          <input {...props("palavras_proibidas")} defaultValue={p?.palavras_proibidas.join(", ")} className={input} />
        </Campo>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="ativo" defaultChecked={p?.ativo ?? true} className="h-4 w-4" />
        Acompanhar este produto (o coletor só lê produtos ativos)
      </label>

      <button type="submit" disabled={pendente} className="rounded-lg bg-teal-700 px-5 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-60">
        {pendente ? "Salvando…" : p ? "Salvar alterações" : "Cadastrar produto"}
      </button>
    </form>
  );
}
