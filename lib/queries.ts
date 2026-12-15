import { sql } from "./db";
import type { CupomRow, FreteRow, PontoDiario, Produto, Situacao } from "./types";

const SITUACAO_COLS = `
  produto_id::int AS produto_id, categoria, marca, produto, loja, link, link_oferta, qtd_unidades::int AS qtd_unidades,
  preco_alvo_compra::float8 AS preco_alvo_compra, preco_teto_nao_comprar::float8 AS preco_teto_nao_comprar,
  preco_atual_brl::float8 AS preco_atual_brl, preco_unitario_brl::float8 AS preco_unitario_brl, ultima_leitura,
  preco_anterior_brl::float8 AS preco_anterior_brl, media_30d::float8 AS media_30d, menor_30d::float8 AS menor_30d,
  menor_historico::float8 AS menor_historico, leituras_30d::int AS leituras_30d,
  desvio_media_pct::float8 AS desvio_media_pct, sinal`;

export async function listarSituacao(): Promise<Situacao[]> {
  const rows = await sql().unsafe(`SELECT ${SITUACAO_COLS} FROM vw_situacao ORDER BY categoria, produto`);
  return rows as unknown as Situacao[];
}

export async function ultimaColeta(): Promise<Date | null> {
  const rows = await sql()`SELECT MAX(executado_em) AS t FROM execucoes`;
  return (rows[0]?.t as Date | null) ?? null;
}

const PRODUTO_COLS = `
  id::int AS id, categoria, marca, produto, loja, tipo, qtd_unidades::int AS qtd_unidades,
  conteudo_quantidade::float8 AS conteudo_quantidade, conteudo_unidade, link,
  preco_min_valido::float8 AS preco_min_valido, preco_max_valido::float8 AS preco_max_valido,
  preco_alvo_compra::float8 AS preco_alvo_compra, preco_teto_nao_comprar::float8 AS preco_teto_nao_comprar,
  palavras_obrigatorias, palavras_proibidas, ativo`;

export async function listarProdutos(): Promise<Produto[]> {
  const rows = await sql().unsafe(`SELECT ${PRODUTO_COLS} FROM produtos ORDER BY categoria, loja, produto`);
  return rows as unknown as Produto[];
}

export async function buscarProduto(id: number): Promise<Produto | null> {
  const rows = await sql().unsafe(`SELECT ${PRODUTO_COLS} FROM produtos WHERE id = $1`, [id]);
  return (rows[0] as unknown as Produto) ?? null;
}

export async function buscarSituacao(id: number): Promise<Situacao | null> {
  const rows = await sql().unsafe(`SELECT ${SITUACAO_COLS} FROM vw_situacao WHERE produto_id = $1`, [id]);
  return (rows[0] as unknown as Situacao) ?? null;
}

export async function serieDiaria(id: number): Promise<PontoDiario[]> {
  const rows = await sql()`
    SELECT to_char(dia, 'YYYY-MM-DD') AS dia, media_brl::float8 AS media, min_brl::float8 AS min,
           max_brl::float8 AS max, leituras::int AS leituras
    FROM vw_media_diaria WHERE produto_id = ${id} ORDER BY dia`;
  return rows as unknown as PontoDiario[];
}

export interface LeituraRecente {
  coletado_em: Date;
  preco_brl: number | null;
  status_validacao: string;
  disponivel: boolean;
  metodo: string | null;
  titulo_encontrado: string | null;
}

export async function leiturasRecentes(id: number, limite = 30): Promise<LeituraRecente[]> {
  const rows = await sql()`
    SELECT coletado_em, preco_brl::float8 AS preco_brl, status_validacao, disponivel, metodo, titulo_encontrado
    FROM leituras WHERE produto_id = ${id} ORDER BY coletado_em DESC, id DESC LIMIT ${limite}`;
  return rows as unknown as LeituraRecente[];
}

export async function listarCupons(): Promise<CupomRow[]> {
  const rows = await sql()`
    SELECT id::int AS id, loja, codigo, tipo, valor::float8 AS valor, minimo::float8 AS minimo,
           teto::float8 AS teto, ativo
    FROM cupons ORDER BY loja, codigo`;
  return rows as unknown as CupomRow[];
}

export async function listarFretes(): Promise<FreteRow[]> {
  const rows = await sql()`
    SELECT loja, frete_padrao::float8 AS frete_padrao, gratis_acima::float8 AS gratis_acima
    FROM fretes ORDER BY loja`;
  return rows as unknown as FreteRow[];
}
