import type { Metadata } from "next";
import Link from "next/link";
import { LinhaOferta, Secao } from "@/components/Ofertas";
import { quando } from "@/lib/format";
import { indexarRegras } from "@/lib/avisos";
import { listarCupons, listarFretes, listarSituacao, ultimaColeta } from "@/lib/queries";

export const metadata: Metadata = { title: "Hoje" };
export const dynamic = "force-dynamic";

type Params = Promise<Record<string, string | string[] | undefined>>;

const porDesvio = (dir: 1 | -1) => (a: { desvio_media_pct: number | null }, b: { desvio_media_pct: number | null }) =>
  ((a.desvio_media_pct ?? 0) - (b.desvio_media_pct ?? 0)) * dir;

export default async function Hoje({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const categoriaParam = typeof sp.categoria === "string" ? sp.categoria : "";

  const [todos, coleta, cuponsDb, fretesDb] = await Promise.all([
    listarSituacao(), ultimaColeta(), listarCupons(), listarFretes(),
  ]);
  const regras = indexarRegras(fretesDb, cuponsDb);
  const categorias = [...new Set(todos.map((s) => s.categoria))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const lista = categoriaParam ? todos.filter((s) => s.categoria === categoriaParam) : todos;

  const comprar = lista.filter((s) => s.sinal === "COMPRAR_AGORA" || s.sinal === "PRECO_BAIXO").sort(porDesvio(1));
  const evitar = lista.filter((s) => s.sinal === "PRECO_ALTO_NAO_COMPRAR").sort(porDesvio(-1));
  const normais = lista.filter((s) => s.sinal === "NORMAL");
  const semLeitura = lista.filter((s) => s.sinal === "SEM_LEITURA");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Hoje</h1>
          <p className="text-sm text-slate-600">
            Última coleta: <strong>{quando(coleta)}</strong> · {lista.length} produtos acompanhados
          </p>
        </div>
      </div>

      {todos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <p className="font-medium">Nenhum produto cadastrado ainda.</p>
          <p className="mt-1 text-sm text-slate-600">
            Importe o catálogo em <Link href="/configuracoes" className="font-medium text-teal-800 underline">Configurações</Link> ou
            cadastre em <Link href="/produtos/novo" className="font-medium text-teal-800 underline">Produtos</Link>.
          </p>
        </div>
      ) : (
        <>
          {categorias.length > 1 && (
            <nav aria-label="Filtrar por categoria" className="flex flex-wrap gap-1.5">
              {[{ nome: "", rotulo: "Todas" }, ...categorias.map((c) => ({ nome: c, rotulo: c }))].map((c) => {
                const ativa = c.nome === categoriaParam;
                return (
                  <Link
                    key={c.nome || "todas"}
                    href={c.nome ? `/?categoria=${encodeURIComponent(c.nome)}` : "/"}
                    aria-current={ativa ? "true" : undefined}
                    className={`rounded-full border px-3 py-1 text-sm ${
                      ativa ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {c.rotulo}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Secao
              id="comprar" titulo="Comprar agora" tom="verde" total={comprar.length}
              subtitulo="Preço baixo: na meta, perto do menor dos últimos 30 dias ou abaixo da média."
              vazio="Nada em preço baixo agora. Volte depois da próxima coleta."
            >
              {comprar.map((s) => <LinhaOferta key={s.produto_id} s={s} tom="verde" regras={regras} />)}
            </Secao>
            <Secao
              id="evitar" titulo="Preços altos, evitar" tom="vermelho" total={evitar.length}
              subtitulo="Acima do teto que você definiu ou bem acima da média de 30 dias."
              vazio="Nenhum preço alto no momento."
            >
              {evitar.map((s) => <LinhaOferta key={s.produto_id} s={s} tom="vermelho" regras={regras} />)}
            </Secao>
          </div>

          <details className="rounded-xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer font-medium">Preço normal ({normais.length})</summary>
            {normais.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Nenhum produto nessa faixa.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {normais.sort(porDesvio(1)).map((s) => <LinhaOferta key={s.produto_id} s={s} tom="neutro" regras={regras} />)}
              </ul>
            )}
          </details>

          <details className="rounded-xl border border-slate-200 bg-white p-4">
            <summary className="cursor-pointer font-medium">Sem leitura ainda ({semLeitura.length})</summary>
            {semLeitura.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">Todos os produtos já têm pelo menos uma leitura.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100">
                {semLeitura.map((s) => (
                  <li key={s.produto_id} className="py-2 text-sm">
                    <Link href={`/produtos/${s.produto_id}`} className="font-medium hover:underline">{s.produto}</Link>
                    <span className="text-slate-600"> · {s.loja}</span>
                  </li>
                ))}
              </ul>
            )}
          </details>
        </>
      )}
    </div>
  );
}
