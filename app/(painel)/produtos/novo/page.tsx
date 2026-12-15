import type { Metadata } from "next";
import Link from "next/link";
import ProdutoForm from "@/components/ProdutoForm";

export const metadata: Metadata = { title: "Novo produto" };

export default function NovoProduto() {
  return (
    <div className="space-y-4">
      <div>
        <Link href="/produtos" className="text-sm text-teal-800 underline">← Produtos</Link>
        <h1 className="text-2xl font-bold">Novo produto</h1>
      </div>
      <ProdutoForm />
    </div>
  );
}
