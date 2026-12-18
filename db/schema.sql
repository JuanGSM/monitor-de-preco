-- =============================================================================
-- Monitor de Preços: schema Postgres (Neon)
-- Pode ser executado mais de uma vez: cria o que falta e recria as views.
-- Aplicar: Neon > SQL Editor > colar este arquivo > Run, ou `npm run db:migrate`.
-- Horários são timestamptz (guardados em UTC); as telas convertem para Brasília.
-- =============================================================================

-- 1. Catálogo de produtos monitorados (editável pelo painel)
CREATE TABLE IF NOT EXISTS produtos (
    id                      BIGSERIAL PRIMARY KEY,
    categoria               TEXT          NOT NULL,
    marca                   TEXT          NOT NULL DEFAULT '',
    produto                 TEXT          NOT NULL,
    loja                    TEXT          NOT NULL,
    tipo                    TEXT          NOT NULL DEFAULT 'Unitario',   -- Unitario | Kit
    qtd_unidades            INT           NOT NULL DEFAULT 1 CHECK (qtd_unidades >= 1),
    conteudo_quantidade     NUMERIC(12,3) NOT NULL DEFAULT 1,
    conteudo_unidade        TEXT          NOT NULL DEFAULT 'un',         -- un | kg | g | ml | l
    link                    TEXT          NOT NULL UNIQUE,
    preco_min_valido        NUMERIC(10,2) NOT NULL DEFAULT 1,
    preco_max_valido        NUMERIC(10,2),
    preco_alvo_compra       NUMERIC(10,2),                               -- meta: comprar a este preço ou menos
    preco_teto_nao_comprar  NUMERIC(10,2),                               -- teto: a partir daqui, evitar
    palavras_obrigatorias   JSONB         NOT NULL DEFAULT '[]'::jsonb,
    palavras_proibidas      JSONB         NOT NULL DEFAULT '[]'::jsonb,
    ativo                   BOOLEAN       NOT NULL DEFAULT TRUE,
    criado_em               TIMESTAMPTZ   NOT NULL DEFAULT now(),
    atualizado_em           TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_produtos_ativo ON produtos (ativo, categoria, loja);

-- 2. Execuções do coletor
CREATE TABLE IF NOT EXISTS execucoes (
    id                BIGSERIAL PRIMARY KEY,
    executado_em      TIMESTAMPTZ NOT NULL DEFAULT now(),
    origem            VARCHAR(20) NOT NULL DEFAULT 'AGENDADA',   -- AGENDADA | MANUAL
    total_itens       INT         NOT NULL DEFAULT 0,
    itens_lidos       INT         NOT NULL DEFAULT 0,
    itens_quarentena  INT         NOT NULL DEFAULT 0,
    duracao_ms        INT
);

-- 3. Leituras de preço (uma linha por produto por coleta)
CREATE TABLE IF NOT EXISTS leituras (
    id                 BIGSERIAL PRIMARY KEY,
    execucao_id        BIGINT      REFERENCES execucoes(id) ON DELETE CASCADE,
    produto_id         BIGINT      NOT NULL REFERENCES produtos(id) ON DELETE CASCADE,
    coletado_em        TIMESTAMPTZ NOT NULL DEFAULT now(),
    preco_brl          NUMERIC(10,2),
    preco_unitario_brl NUMERIC(10,2),
    status_validacao   VARCHAR(20) NOT NULL DEFAULT 'OK',        -- OK | QUARENTENA | INDISPONIVEL | FALHA
    disponivel         BOOLEAN     NOT NULL DEFAULT TRUE,
    modalidade_preco   VARCHAR(20) NOT NULL DEFAULT 'regular',
    metodo             TEXT,
    titulo_encontrado  TEXT,
    link_encontrado    TEXT,
    avisos             JSONB       NOT NULL DEFAULT '[]'::jsonb,
    CONSTRAINT ck_leituras_preco_positivo CHECK (preco_brl IS NULL OR preco_brl > 0)
);
CREATE INDEX IF NOT EXISTS ix_leituras_produto_data ON leituras (produto_id, coletado_em DESC);
CREATE INDEX IF NOT EXISTS ix_leituras_data ON leituras (coletado_em DESC);

-- 4. Cupons e regras de frete (usados na cesta)
CREATE TABLE IF NOT EXISTS cupons (
    id      BIGSERIAL PRIMARY KEY,
    loja    TEXT          NOT NULL,
    codigo  TEXT          NOT NULL,
    tipo    TEXT          NOT NULL,
    valor   NUMERIC(10,2) NOT NULL CHECK (valor > 0),
    minimo  NUMERIC(10,2) NOT NULL DEFAULT 0,
    teto    NUMERIC(10,2),
    ativo   BOOLEAN       NOT NULL DEFAULT TRUE,
    UNIQUE (loja, codigo)
);

-- Tipos: fixo e percentual abatem a compra; frete abate o frete (valor = R$ de abatimento).
ALTER TABLE cupons DROP CONSTRAINT IF EXISTS cupons_tipo_check;
ALTER TABLE cupons ADD CONSTRAINT cupons_tipo_check CHECK (tipo IN ('fixo', 'percentual', 'frete'));

CREATE TABLE IF NOT EXISTS fretes (
    loja          TEXT PRIMARY KEY,
    frete_padrao  NUMERIC(10,2) NOT NULL DEFAULT 0,
    gratis_acima  NUMERIC(10,2) NOT NULL DEFAULT 0
);

-- =============================================================================
-- Views
-- =============================================================================

-- Leituras válidas (sem quarentena, indisponível ou falha)
CREATE OR REPLACE VIEW vw_leituras_validas AS
SELECT id, execucao_id, produto_id, coletado_em, preco_brl, preco_unitario_brl, metodo,
       titulo_encontrado, link_encontrado
FROM leituras
WHERE preco_brl IS NOT NULL AND status_validacao = 'OK' AND disponivel;

-- Situação atual de cada produto ativo: último preço, comparação com 30 dias e sinal
--   COMPRAR_AGORA         preço baixo (meta atingida, perto do menor dos 30 dias ou bem abaixo da média)
--   PRECO_BAIXO           abaixo da média de 30 dias
--   NORMAL
--   PRECO_ALTO_NAO_COMPRAR acima do teto ou bem acima da média
--   SEM_LEITURA           ainda sem leitura válida
CREATE OR REPLACE VIEW vw_situacao AS
WITH ultima AS (
    SELECT DISTINCT ON (produto_id)
           produto_id, preco_brl, preco_unitario_brl, coletado_em, link_encontrado
    FROM vw_leituras_validas
    ORDER BY produto_id, coletado_em DESC, id DESC
),
anterior AS (
    SELECT produto_id, preco_brl AS preco_anterior_brl
    FROM (
        SELECT produto_id, preco_brl,
               ROW_NUMBER() OVER (PARTITION BY produto_id ORDER BY coletado_em DESC, id DESC) AS rn
        FROM vw_leituras_validas
    ) t
    WHERE rn = 2
),
est AS (
    SELECT produto_id,
           ROUND(AVG(preco_brl) FILTER (WHERE coletado_em >= now() - interval '30 days'), 2) AS media_30d,
           MIN(preco_brl)       FILTER (WHERE coletado_em >= now() - interval '30 days')     AS menor_30d,
           MIN(preco_brl)                                                                     AS menor_historico,
           COUNT(*) FILTER (WHERE coletado_em >= now() - interval '30 days')                  AS leituras_30d
    FROM vw_leituras_validas
    GROUP BY produto_id
),
calc AS (
    SELECT p.id AS produto_id, p.categoria, p.marca, p.produto, p.loja, p.link,
           p.qtd_unidades, p.preco_alvo_compra, p.preco_teto_nao_comprar,
           u.preco_brl AS preco_atual_brl, u.preco_unitario_brl, u.coletado_em AS ultima_leitura,
           COALESCE(u.link_encontrado, p.link) AS link_oferta,
           a.preco_anterior_brl, e.media_30d, e.menor_30d, e.menor_historico, e.leituras_30d,
           (u.preco_brl - e.media_30d) / NULLIF(e.media_30d, 0) * 100 AS desvio
    FROM produtos p
    LEFT JOIN ultima u   ON u.produto_id = p.id
    LEFT JOIN anterior a ON a.produto_id = p.id
    LEFT JOIN est e      ON e.produto_id = p.id
    WHERE p.ativo
)
SELECT produto_id, categoria, marca, produto, loja, link, link_oferta, qtd_unidades,
       preco_alvo_compra, preco_teto_nao_comprar,
       preco_atual_brl, preco_unitario_brl, ultima_leitura, preco_anterior_brl,
       media_30d, menor_30d, menor_historico, leituras_30d,
       ROUND(desvio, 2) AS desvio_media_pct,
       CASE
           WHEN preco_atual_brl IS NULL THEN 'SEM_LEITURA'
           WHEN (preco_teto_nao_comprar IS NOT NULL AND preco_atual_brl >= preco_teto_nao_comprar)
                OR desvio >= 8 THEN 'PRECO_ALTO_NAO_COMPRAR'
           WHEN (preco_alvo_compra IS NOT NULL AND preco_atual_brl <= preco_alvo_compra)
                OR (leituras_30d >= 3 AND preco_atual_brl <= menor_30d * 1.005)
                OR desvio <= -8 THEN 'COMPRAR_AGORA'
           WHEN desvio <= -4 THEN 'PRECO_BAIXO'
           ELSE 'NORMAL'
       END AS sinal
FROM calc;

-- Média diária dos últimos 30 dias por produto (para o gráfico do produto)
CREATE OR REPLACE VIEW vw_media_diaria AS
SELECT produto_id,
       (coletado_em AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
       ROUND(AVG(preco_brl), 2) AS media_brl,
       MIN(preco_brl)           AS min_brl,
       MAX(preco_brl)           AS max_brl,
       COUNT(*)                 AS leituras
FROM vw_leituras_validas
WHERE coletado_em >= now() - interval '90 days'
GROUP BY produto_id, (coletado_em AT TIME ZONE 'America/Sao_Paulo')::date;
