import NavLinks from "@/components/NavLinks";
import { sair } from "../login/actions";
import { exigirSessao } from "@/lib/guard";

export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  await exigirSessao();
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <span className="font-bold text-slate-900">Monitor de Preços</span>
          <NavLinks />
          <form action={sair}>
            <button type="submit" className="rounded-md px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200">
              Sair
            </button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </>
  );
}
