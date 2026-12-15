"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", rotulo: "Hoje" },
  { href: "/produtos", rotulo: "Produtos" },
  { href: "/cesta", rotulo: "Cesta" },
  { href: "/configuracoes", rotulo: "Configurações" },
];

export default function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-wrap gap-1">
      {LINKS.map((l) => {
        const ativo = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={ativo ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${
              ativo ? "bg-teal-700 text-white" : "text-slate-700 hover:bg-slate-200"
            }`}
          >
            {l.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
