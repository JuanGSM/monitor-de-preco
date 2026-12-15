import type { Metadata } from "next";
import Link from "next/link";
import { reais } from "@/lib/format";
import { listarProdutos } from "@/lib/queries";
import { alternarAtivo } from "./actions";

export const metadata: Metadata = { title: "Produtos" };
export const dynamic = "force-dynamic";

type Params = Promise<Record<string, string | string[] | undefined>>;
const um = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function Produtos({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const q = um(sp.q).trim().toLowerCase();
  const estado = um(sp.estado); // "", "ativos", "inativos"
  const todos = await listarProdutos();
  const lista = todos.filter((p) => {
    if (estado === "ativos" && !p.ativo) return false;
    if (estado === "inativos" && p.ativo) return false;
    return !q || `${p.produto} ${p.marca} ${p.loja} ${p.categoria}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Produtos</h1>
          <p className="text-sm text-slate-600">{todos.length} cadastrados · {todos.filter((p) => p.ativo).length} ativos</p>
        </div>
        <Link href="/produtos/novo" className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white hover:bg-teal-800">
          Novo produto
        </Link>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="min-w-48 flex-1">
          <label htmlFor="q" className="mb-1 block text-sm font-medium text-slate-700">Buscar</label>
          <input id="q" name="q" defaultValue={um(sp.q)} placeholder="produto, marca, loja ou categoria" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
        </div>
        <div>
          <label htmlFor="estado" className="mb-1 block text-sm font-medium text-slate-700">Situação</label>
          <select id="estado" name="estado" defaultValue={estado} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
            <option value="">Todos</option>
            <option value="ativos">Ativos</option>
            <option value="inativos">Inativos</option>
          </select>
        </div>
        <button type="submit" className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium hover:bg-slate-100">Filtrar</button>
      </form>

      {lista.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          {todos.length === 0 ? "Nenhum produto ainda. Cadastre um ou importe o catálogo em Configurações." : "Nenhum produto encontrado com esse filtro."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Catálogo de produtos</caption>
            <thead className="bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2">Produto</th>
                <th scope="col" className="px-3 py-2">Loja</th>
                <th scope="col" className="px-3 py-2">Meta</th>
                <th scope="col" className="px-3 py-2">Teto</th>
                <th scope="col" className="px-3 py-2">Ativo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lista.map((p) => (
                <tr key={p.id} className={p.ativo ? "" : "bg-slate-50 text-slate-500"}>
                  <td className="px-3 py-2">
                    <Link href={`/produtos/${p.id}`} className="font-medium text-slate-900 hover:underline">{p.produto}</Link>
                    <div className="text-xs text-slate-600">{p.categoria}</div>
                  </td>
                  <td className="px-3 py-2">{p.loja}</td>
                  <td className="px-3 py-2">{reais(p.preco_alvo_compra)}</td>
                  <td className="px-3 py-2">{reais(p.preco_teto_nao_comprar)}</td>
                  <td className="px-3 py-2">
                    <form action={alternarAtivo}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" aria-label={`${p.ativo ? "Desativar" : "Ativar"} ${p.produto}`}
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${p.ativo ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>
                        {p.ativo ? "Ativo" : "Inativo"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
