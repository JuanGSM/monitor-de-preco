"use client";

import { useActionState } from "react";
import type { SimplesState } from "@/app/(painel)/configuracoes/actions";

const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2";

type Campo = { nome: string; rotulo: string; tipo?: "text" | "select"; opcoes?: [string, string][]; obrigatorio?: boolean; dica?: string };

export default function FormSimples({
  action, campos, botao,
}: { action: (prev: SimplesState, fd: FormData) => Promise<SimplesState>; campos: Campo[]; botao: string }) {
  const [state, acao, pendente] = useActionState<SimplesState, FormData>(action, {});
  return (
    <form action={acao} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {campos.map((c) => (
          <div key={c.nome}>
            <label htmlFor={`f-${c.nome}`} className="mb-1 block text-sm font-medium text-slate-700">{c.rotulo}</label>
            {c.tipo === "select" ? (
              <select id={`f-${c.nome}`} name={c.nome} className={input} required={c.obrigatorio}>
                {c.opcoes?.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            ) : (
              <input id={`f-${c.nome}`} name={c.nome} className={input} required={c.obrigatorio} inputMode="text" />
            )}
            {c.dica && <p className="mt-1 text-xs text-slate-600">{c.dica}</p>}
          </div>
        ))}
      </div>
      {state.erro && <p role="alert" className="text-sm font-medium text-red-700">{state.erro}</p>}
      {state.ok && <p role="status" className="text-sm font-medium text-emerald-800">Salvo.</p>}
      <button type="submit" disabled={pendente} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800 disabled:opacity-60">
        {pendente ? "Salvando…" : botao}
      </button>
    </form>
  );
}
