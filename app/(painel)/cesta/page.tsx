import type { Metadata } from "next";
import Link from "next/link";
import { otimizarCesta, type Cupom, type Frete, type Oferta } from "@/lib/cesta";
import { hrefSeguro, quando, reais } from "@/lib/format";
import { separarPorFrescor } from "@/lib/frescor";
import { listarCupons, listarFretes, listarSituacao } from "@/lib/queries";

export const metadata: Metadata = { title: "Cesta" };
export const dynamic = "force-dynamic";

export default async function Cesta() {
  const [situacao, cuponsDb, fretesDb] = await Promise.all([listarSituacao(), listarCupons(), listarFretes()]);

  const { recentes, antigas } = separarPorFrescor(situacao);

  const ofertas: Oferta[] = recentes.map((s) => ({
    produtoId: s.produto_id,
    categoria: s.categoria,
    loja: s.loja,
    produto: s.produto,
    preco: s.preco_atual_brl as number,
    precoUnitario: s.preco_unitario_brl ?? (s.preco_atual_brl as number),
    link: s.link_oferta,
  }));

  const cupons: Record<string, Cupom[]> = {};
  for (const c of cuponsDb) {
    if (!c.ativo) continue;
    (cupons[c.loja] ??= []).push({ codigo: c.codigo, tipo: c.tipo, valor: c.valor, minimo: c.minimo, teto: c.teto });
  }
  const fretes: Record<string, Frete> = {};
  for (const f of fretesDb) fretes[f.loja] = { padrao: f.frete_padrao, gratisAcima: f.gratis_acima };

  const r = otimizarCesta(ofertas, cupons, fretes);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Cesta otimizada</h1>
        <p className="text-sm text-slate-600">
          Compra um item de cada categoria nas lojas que dão o menor total, já com o melhor cupom e o frete de cada loja.
          Usa só preços lidos nos últimos 7 dias{antigas > 0 ? ` (${antigas} produtos com leitura antiga ficaram de fora)` : ""}.
        </p>
      </div>

      {r.categorias === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
          Ainda não há preços recentes para montar a cesta. Depois da próxima coleta ela aparece aqui.
          <div className="mt-2"><Link href="/produtos" className="font-medium text-teal-800 underline">Ver produtos</Link></div>
        </div>
      ) : (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <dt className="text-sm text-slate-600">Total otimizado</dt>
              <dd className="text-2xl font-bold text-emerald-700">{reais(r.total)}</dd>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <dt className="text-sm text-slate-600">Comprando só o mais barato de cada categoria</dt>
              <dd className="text-2xl font-bold">{reais(r.totalIngenuo)}</dd>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <dt className="text-sm text-slate-600">Economia</dt>
              <dd className="text-2xl font-bold text-emerald-700">{reais(r.economia)}</dd>
            </div>
          </dl>
          {!r.forcaBruta && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Muitas categorias para testar todas as combinações. A cesta parte da escolha mais barata de cada categoria e vai trocando de loja enquanto o total diminui (pode não ser o mínimo absoluto).
            </p>
          )}

          <section aria-labelledby="lojas" className="space-y-3">
            <h2 id="lojas" className="text-lg font-bold">Por loja</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {r.lojas.map((l) => (
                <article key={l.loja} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-bold">{l.loja}</h3>
                    <p className="text-lg font-bold">{reais(l.total)}</p>
                  </div>
                  <ul className="mt-2 divide-y divide-slate-100 text-sm">
                    {l.itens.map((i) => {
                      const href = hrefSeguro(i.link);
                      return (
                        <li key={i.produtoId} className="flex justify-between gap-3 py-1.5">
                          <span className="min-w-0">
                            <span className="text-xs text-slate-600">{i.categoria}</span>
                            <br />
                            {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-800 underline">{i.produto}</a> : i.produto}
                          </span>
                          <span className="shrink-0 font-medium">{reais(i.preco)}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
                    <div><dt>Subtotal</dt><dd className="font-semibold text-slate-900">{reais(l.subtotal)}</dd></div>
                    <div><dt>Cupom{l.cupom ? ` ${l.cupom}` : ""}</dt><dd className="font-semibold text-emerald-700">{l.desconto > 0 ? `− ${reais(l.desconto)}` : "—"}</dd></div>
                    <div><dt>Frete{l.cupomFrete ? ` (cupom ${l.cupomFrete})` : ""}</dt><dd className="font-semibold text-slate-900">{l.frete === 0 ? "Grátis" : reais(l.frete)}</dd></div>
                  </dl>
                </article>
              ))}
            </div>
          </section>
        </>
      )}
      {recentes[0] && <p className="text-xs text-slate-500">Leitura mais recente considerada: {quando(recentes.map((s) => s.ultima_leitura).filter(Boolean).sort().at(-1) as Date)}</p>}
    </div>
  );
}
