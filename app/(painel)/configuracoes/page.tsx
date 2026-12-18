import type { Metadata } from "next";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import FormSimples from "@/components/FormSimples";
import ImportarCatalogo from "@/components/ImportarCatalogo";
import { reais } from "@/lib/format";
import { listarCupons, listarFretes } from "@/lib/queries";
import { alternarCupom, removerCupom, removerFrete, salvarCupom, salvarFrete } from "./actions";

export const metadata: Metadata = { title: "Configurações" };
export const dynamic = "force-dynamic";

const card = "rounded-xl border border-slate-200 bg-white p-4 shadow-sm";

export default async function Configuracoes() {
  const [cupons, fretes] = await Promise.all([listarCupons(), listarFretes()]);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Configurações</h1>

      <section aria-labelledby="imp" className={card}>
        <h2 id="imp" className="mb-1 text-lg font-bold">Importar catálogo</h2>
        <p className="mb-3 text-sm text-slate-600">Envie o produtos_config.json do coletor antigo para trazer produtos, metas, cupons e fretes de uma vez.</p>
        <ImportarCatalogo />
      </section>

      <section aria-labelledby="cup" className={card}>
        <h2 id="cup" className="mb-1 text-lg font-bold">Cupons</h2>
        <p className="mb-3 text-sm text-slate-600">A cesta usa o melhor cupom ativo de cada loja.</p>
        {cupons.length === 0 ? (
          <p className="mb-3 text-sm text-slate-600">Nenhum cupom cadastrado.</p>
        ) : (
          <div className="mb-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-600">
                <tr><th scope="col" className="py-1 pr-3">Loja</th><th scope="col" className="py-1 pr-3">Código</th><th scope="col" className="py-1 pr-3">Desconto</th><th scope="col" className="py-1 pr-3">Mínimo</th><th scope="col" className="py-1 pr-3">Teto</th><th scope="col" className="py-1">Ações</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cupons.map((c) => (
                  <tr key={c.id} className={c.ativo ? "" : "text-slate-500"}>
                    <td className="py-1.5 pr-3">{c.loja}</td>
                    <td className="py-1.5 pr-3 font-mono">{c.codigo}</td>
                    <td className="py-1.5 pr-3">{c.tipo === "percentual" ? `${c.valor}%` : c.tipo === "frete" ? `Frete − ${reais(c.valor)}` : reais(c.valor)}</td>
                    <td className="py-1.5 pr-3">{reais(c.minimo)}</td>
                    <td className="py-1.5 pr-3">{c.teto ? reais(c.teto) : "—"}</td>
                    <td className="py-1.5">
                      <div className="flex gap-2">
                        <form action={alternarCupom}>
                          <input type="hidden" name="id" value={c.id} />
                          <button type="submit" className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-100">{c.ativo ? "Desativar" : "Ativar"}</button>
                        </form>
                        <form action={removerCupom}>
                          <input type="hidden" name="id" value={c.id} />
                          <BotaoConfirmar rotulo="Excluir" mensagem={`Excluir o cupom ${c.codigo}?`} className="rounded-md border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50" />
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3 className="mb-2 text-sm font-semibold">Adicionar ou atualizar cupom</h3>
        <FormSimples
          action={salvarCupom}
          botao="Salvar cupom"
          campos={[
            { nome: "loja", rotulo: "Loja", obrigatorio: true },
            { nome: "codigo", rotulo: "Código", obrigatorio: true },
            { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: [["percentual", "Percentual (%)"], ["fixo", "Valor fixo (R$)"], ["frete", "Desconto no frete (R$)"]] },
            { nome: "valor", rotulo: "Valor", obrigatorio: true, dica: "No cupom de frete, é quanto abate do frete (use um valor alto para frete grátis)." },
            { nome: "minimo", rotulo: "Compra mínima (R$)", dica: "Deixe vazio para sem mínimo." },
            { nome: "teto", rotulo: "Desconto máximo (R$)", dica: "Só para percentual. Opcional." },
          ]}
        />
      </section>

      <section aria-labelledby="fre" className={card}>
        <h2 id="fre" className="mb-1 text-lg font-bold">Frete por loja</h2>
        <p className="mb-3 text-sm text-slate-600">Sem regra cadastrada, a cesta estima R$ 19,90 de frete e grátis acima de R$ 99,00.</p>
        {fretes.length === 0 ? (
          <p className="mb-3 text-sm text-slate-600">Nenhuma regra cadastrada.</p>
        ) : (
          <div className="mb-4 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead className="text-xs uppercase text-slate-600">
                <tr><th scope="col" className="py-1 pr-3">Loja</th><th scope="col" className="py-1 pr-3">Frete padrão</th><th scope="col" className="py-1 pr-3">Grátis acima de</th><th scope="col" className="py-1">Ações</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fretes.map((f) => (
                  <tr key={f.loja}>
                    <td className="py-1.5 pr-3">{f.loja}</td>
                    <td className="py-1.5 pr-3">{reais(f.frete_padrao)}</td>
                    <td className="py-1.5 pr-3">{reais(f.gratis_acima)}</td>
                    <td className="py-1.5">
                      <form action={removerFrete}>
                        <input type="hidden" name="loja" value={f.loja} />
                        <BotaoConfirmar rotulo="Excluir" mensagem={`Excluir a regra de frete de ${f.loja}?`} className="rounded-md border border-red-300 px-2 py-1 text-xs text-red-700 hover:bg-red-50" />
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3 className="mb-2 text-sm font-semibold">Adicionar ou atualizar regra</h3>
        <FormSimples
          action={salvarFrete}
          botao="Salvar frete"
          campos={[
            { nome: "loja", rotulo: "Loja", obrigatorio: true },
            { nome: "frete_padrao", rotulo: "Frete padrão (R$)", obrigatorio: true },
            { nome: "gratis_acima", rotulo: "Grátis acima de (R$)", obrigatorio: true },
          ]}
        />
      </section>
    </div>
  );
}
