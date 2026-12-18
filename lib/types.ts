export type Sinal = "COMPRAR_AGORA" | "PRECO_BAIXO" | "NORMAL" | "PRECO_ALTO_NAO_COMPRAR" | "SEM_LEITURA";

export interface Situacao {
  produto_id: number;
  categoria: string;
  marca: string;
  produto: string;
  loja: string;
  link: string;
  link_oferta: string;
  qtd_unidades: number;
  preco_alvo_compra: number | null;
  preco_teto_nao_comprar: number | null;
  preco_atual_brl: number | null;
  preco_unitario_brl: number | null;
  ultima_leitura: Date | null;
  preco_anterior_brl: number | null;
  media_30d: number | null;
  menor_30d: number | null;
  menor_historico: number | null;
  leituras_30d: number | null;
  desvio_media_pct: number | null;
  sinal: Sinal;
}

export interface Produto {
  id: number;
  categoria: string;
  marca: string;
  produto: string;
  loja: string;
  tipo: string;
  qtd_unidades: number;
  conteudo_quantidade: number;
  conteudo_unidade: string;
  link: string;
  preco_min_valido: number;
  preco_max_valido: number | null;
  preco_alvo_compra: number | null;
  preco_teto_nao_comprar: number | null;
  palavras_obrigatorias: string[];
  palavras_proibidas: string[];
  ativo: boolean;
}

export interface PontoDiario {
  dia: string; // YYYY-MM-DD
  media: number;
  min: number;
  max: number;
  leituras: number;
}

export interface CupomRow {
  id: number;
  loja: string;
  codigo: string;
  tipo: "fixo" | "percentual" | "frete";
  valor: number;
  minimo: number;
  teto: number | null;
  ativo: boolean;
}

export interface FreteRow {
  loja: string;
  frete_padrao: number;
  gratis_acima: number;
}
