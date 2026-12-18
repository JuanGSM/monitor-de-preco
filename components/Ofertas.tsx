import Link from "next/link";
import { avisosDaOferta, temAviso, type RegrasPorLoja } from "@/lib/avisos";
import { hrefSeguro, pct, quando, reais } from "@/lib/format";
import type { Situacao } from "@/lib/types";

function Avisos({ s, regras }: { s: Situacao; regras: RegrasPorLoja }) {
  const a = avisosDaOferta(s.loja, s.preco_atual_brl, regras);
  if (!temAviso(a) && a.faltaParaFreteGratis === null) return null;
  const selo = "rounded-full px-2 py-0.5 text-xs font-semibold";
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Frete e cupons">
      {a.freteGratis && <li className={`${selo} bg-emerald-100 text-emerald-800`}>Frete grátis</li>}
      {a.cuponsFrete.map((c) => (
        <li key={`f-${c.codigo}`} className={`${selo} bg-sky-100 text-sky-900`}>
          Cupom de frete {c.codigo} (− {reais(c.abatimento)})
        </li>
      ))}
      {a.cuponsCompra.map((c) => (
        <li key={`c-${c.codigo}`} className={`${selo} bg-amber-100 text-amber-900`}>
          Cupom {c.codigo}: − {reais(c.desconto)}
        </li>
      ))}
      {!a.freteGratis && a.faltaParaFreteGratis !== null && (
        <li className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
          Faltam {reais(a.faltaParaFreteGratis)} para frete grátis
        </li>
      )}
    </ul>
  );
}

export function LinhaOferta({
  s, tom, regras,
}: { s: Situacao; tom: "verde" | "vermelho" | "neutro"; regras: RegrasPorLoja }) {
  const href = hrefSeguro(s.link_oferta) ?? hrefSeguro(s.link);
  const cor = tom === "verde" ? "text-emerald-700" : tom === "vermelho" ? "text-red-700" : "text-slate-700";
  return (
    <li className="py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/produtos/${s.produto_id}`} className="font-medium text-slate-900 hover:underline">
            {s.produto}
          </Link>
          <p className="text-xs text-slate-600">
            {s.loja} · {s.categoria}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className={`text-lg font-bold ${cor}`}>{reais(s.preco_atual_brl)}</p>
          <p className={`text-xs font-semibold ${cor}`}>{pct(s.desvio_media_pct)} vs média</p>
        </div>
      </div>
      <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-slate-600">
        <div className="flex gap-1">
          <dt>Antes</dt>
          <dd className="font-medium">{reais(s.preco_anterior_brl)}</dd>
        </div>
        <div className="flex gap-1">
          <dt>Média 30d</dt>
          <dd className="font-medium">{reais(s.media_30d)}</dd>
        </div>
        {s.preco_alvo_compra !== null && (
          <div className="flex gap-1">
            <dt>Meta</dt>
            <dd className="font-medium">{reais(s.preco_alvo_compra)}</dd>
          </div>
        )}
        {s.preco_teto_nao_comprar !== null && (
          <div className="flex gap-1">
            <dt>Teto</dt>
            <dd className="font-medium">{reais(s.preco_teto_nao_comprar)}</dd>
          </div>
        )}
        <div className="flex gap-1">
          <dt>Lido em</dt>
          <dd className="font-medium">{quando(s.ultima_leitura)}</dd>
        </div>
        {href && (
          <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-800 underline">
            Ver oferta ↗
          </a>
        )}
      </dl>
      <Avisos s={s} regras={regras} />
    </li>
  );
}

export function Secao({
  id, titulo, subtitulo, tom, vazio, children, total,
}: {
  id: string; titulo: string; subtitulo: string; tom: "verde" | "vermelho"; vazio: string;
  children: React.ReactNode; total: number;
}) {
  const borda = tom === "verde" ? "border-emerald-600" : "border-red-600";
  const chip = tom === "verde" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800";
  return (
    <section aria-labelledby={id} className={`rounded-xl border border-slate-200 border-t-4 bg-white p-4 shadow-sm ${borda}`}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 id={id} className="text-lg font-bold">
          {titulo}
        </h2>
        <span className={`rounded-full px-2.5 py-0.5 text-sm font-semibold ${chip}`}>{total}</span>
      </div>
      <p className="mb-2 text-sm text-slate-600">{subtitulo}</p>
      {total === 0 ? <p className="py-6 text-center text-sm text-slate-600">{vazio}</p> : <ul className="divide-y divide-slate-100">{children}</ul>}
    </section>
  );
}
