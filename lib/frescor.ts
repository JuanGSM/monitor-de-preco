import type { Situacao } from "./types";

const IDADE_MAXIMA_MS = 7 * 24 * 3600 * 1000;

/** Separa produtos com preço lido nos últimos 7 dias dos que só têm leitura antiga. */
export function separarPorFrescor(lista: Situacao[]): { recentes: Situacao[]; antigas: number } {
  const agora = Date.now();
  const comPreco = lista.filter((s) => s.preco_atual_brl !== null && s.preco_atual_brl > 0);
  const recentes = comPreco.filter(
    (s) => s.ultima_leitura && agora - new Date(s.ultima_leitura).getTime() <= IDADE_MAXIMA_MS,
  );
  return { recentes, antigas: comPreco.length - recentes.length };
}
