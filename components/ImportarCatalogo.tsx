"use client";

import { useActionState, useRef, useState } from "react";
import { importarCatalogo, type ImportState } from "@/app/(painel)/configuracoes/actions";

export default function ImportarCatalogo() {
  const [state, action, pendente] = useActionState<ImportState, FormData>(importarCatalogo, {});
  const [conteudo, setConteudo] = useState("");
  const [nome, setNome] = useState("");
  const [erroLeitura, setErroLeitura] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <form action={action} className="space-y-3">
      <div>
        <label htmlFor="arquivo" className="mb-1 block text-sm font-medium text-slate-700">Arquivo produtos_config.json</label>
        <input
          ref={inputRef}
          id="arquivo"
          type="file"
          accept=".json,application/json"
          className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-200 file:px-3 file:py-2"
          onChange={async (ev) => {
            const f = ev.target.files?.[0];
            setErroLeitura("");
            if (!f) { setConteudo(""); setNome(""); return; }
            if (f.size > 2_000_000) { setErroLeitura("Arquivo grande demais (limite de 2 MB)."); setConteudo(""); return; }
            setNome(f.name);
            setConteudo(await f.text());
          }}
        />
      </div>
      <input type="hidden" name="conteudo" value={conteudo} />
      <button type="submit" disabled={pendente || !conteudo}
        className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
        {pendente ? "Importando…" : "Importar catálogo"}
      </button>
      <p className="text-xs text-slate-600">Produtos com o mesmo link são atualizados. Itens da Shopee são ignorados.</p>

      {erroLeitura && <p role="alert" className="text-sm font-medium text-red-700">{erroLeitura}</p>}
      {state.erro && <p role="alert" className="text-sm font-medium text-red-700">{state.erro}</p>}
      {state.ok && state.resumo && (
        <div role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="font-semibold">Importação concluída{nome ? ` (${nome})` : ""}.</p>
          <ul className="mt-1 list-disc pl-5">
            <li>{state.resumo.novos} produtos novos, {state.resumo.atualizados} atualizados</li>
            <li>{state.resumo.cupons} cupons e {state.resumo.fretes} regras de frete</li>
            <li>{state.resumo.ignoradosShopee} itens da Shopee ignorados</li>
            {state.resumo.invalidos.length > 0 && <li>{state.resumo.invalidos.length} itens inválidos, não importados</li>}
          </ul>
          {state.resumo.invalidos.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-red-800">
              {state.resumo.invalidos.slice(0, 10).map((i) => <li key={i.indice}>#{i.indice + 1} {i.produto}: {i.erros}</li>)}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
