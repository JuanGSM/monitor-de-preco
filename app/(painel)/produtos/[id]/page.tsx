import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import GraficoPreco from "@/components/GraficoPreco";
import ProdutoForm from "@/components/ProdutoForm";
import { hrefSeguro, pct, quando, reais } from "@/lib/format";
import { buscarProduto, buscarSituacao, leiturasRecentes, serieDiaria } from "@/lib/queries";
import { excluirProduto } from "../actions";

export const metadata: Metadata = { title: "Produto" };
export const dynamic = "force-dynamic";

const ROTULO_SINAL: Record<string, { texto: string; classe: string }> = {
  COMPRAR_AGORA: { texto: "Comprar agora", classe: "bg-emerald-100 text-emerald-800" },
  PRECO_BAIXO: { texto: "Preço baixo", classe: "bg-emerald-100 text-emerald-800" },
  NORMAL: { texto: "Preço normal", classe: "bg-slate-200 text-slate-700" },
  PRECO_ALTO_NAO_COMPRAR: { texto: "Preço alto, evitar", classe: "bg-red-100 text-red-800" },
  SEM_LEITURA: { texto: "Sem leitura", classe: "bg-slate-200 text-slate-700" },
};

export default async function ProdutoDetalhe({ params }: { params: Promise<{ id: string }> }) {
  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id < 1) notFound();

  const produto = await buscarProduto(id);
  if (!produto) notFound();
  const [situacao, serie, leituras] = await Promise.all([buscarSituacao(id), serieDiaria(id), leiturasRecentes(id)]);
  const sinal = ROTULO_SINAL[situacao?.sinal ?? "SEM_LEITURA"];
  const href = hrefSeguro(situacao?.link_oferta) ?? hrefSeguro(produto.link);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/produtos" className="text-sm text-teal-800 underline">← Produtos</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{produto.produto}</h1>
          {produto.ativo && <span className={`rounded-full px-3 py-1 text-sm font-semibold ${sinal.classe}`}>{sinal.texto}</span>}
          {!produto.ativo && <span className="rounded-full bg-slate-200 px-3 py-1 text-sm font-semibold text-slate-700">Inativo</span>}
        </div>
        <p className="text-sm text-slate-600">
          {produto.loja} · {produto.categoria}
          {href && <> · <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-teal-800 underline">Abrir na loja ↗</a></>}
        </p>
      </div>

      {situacao && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            ["Preço atual", reais(situacao.preco_atual_brl)],
            ["Anterior", reais(situacao.preco_anterior_brl)],
            ["Média 30 dias", reais(situacao.media_30d)],
            ["Menor histórico", reais(situacao.menor_historico)],
            ["Vs média", pct(situacao.desvio_media_pct)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-slate-200 bg-white p-3">
              <dt className="text-xs text-slate-600">{k}</dt>
              <dd className="text-lg font-bold">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <section aria-labelledby="hist" className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 id="hist" className="mb-2 text-lg font-bold">Histórico de preços</h2>
        <GraficoPreco pontos={serie} alvo={produto.preco_alvo_compra} teto={produto.preco_teto_nao_comprar} />
      </section>

      <section aria-labelledby="leituras" className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 id="leituras" className="mb-2 text-lg font-bold">Leituras recentes</h2>
        {leituras.length === 0 ? (
          <p className="text-sm text-slate-600">O coletor ainda não leu este produto.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-600">
                <tr><th scope="col" className="py-1 pr-3">Quando</th><th scope="col" className="py-1 pr-3">Preço</th><th scope="col" className="py-1 pr-3">Situação</th><th scope="col" className="py-1">Origem</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leituras.map((l, i) => (
                  <tr key={`${l.coletado_em.toISOString()}-${i}`}>
                    <td className="py-1 pr-3">{quando(l.coletado_em)}</td>
                    <td className="py-1 pr-3 font-medium">{reais(l.preco_brl)}</td>
                    <td className="py-1 pr-3">{l.disponivel ? l.status_validacao : "INDISPONIVEL"}</td>
                    <td className="py-1 text-slate-600">{l.metodo ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="editar">
        <h2 id="editar" className="mb-2 text-lg font-bold">Editar produto</h2>
        <ProdutoForm produto={produto} />
        <form action={excluirProduto} className="mt-4">
          <input type="hidden" name="id" value={produto.id} />
          <BotaoConfirmar
            rotulo="Excluir produto e histórico"
            mensagem="Excluir este produto e todas as leituras dele? Não dá para desfazer."
            className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
          />
        </form>
      </section>
    </div>
  );
}
