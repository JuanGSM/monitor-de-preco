"""Acesso ao Postgres (Neon): lê o catálogo e grava execuções e leituras."""
from __future__ import annotations

import os
from decimal import Decimal
from pathlib import Path
from typing import Any

import psycopg
from psycopg.types.json import Jsonb

from .modelos import OfferResult
from .validacao import eh_variacao_anomala, normalize_match_text

RAIZ = Path(__file__).resolve().parent.parent


def carregar_env() -> None:
    """Carrega .env (coletor/ e raiz do projeto) se python-dotenv estiver instalado. Em produção vem dos Secrets."""
    try:
        from dotenv import load_dotenv
    except ImportError:
        return
    for pasta in (Path(__file__).resolve().parent, RAIZ):
        load_dotenv(pasta / ".env", override=False)


def conectar() -> psycopg.Connection:
    carregar_env()
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        raise RuntimeError(
            "DATABASE_URL não definida. Em produção, crie o Secret DATABASE_URL no GitHub; "
            "localmente, coloque DATABASE_URL=postgresql://... em um arquivo .env."
        )
    return psycopg.connect(url, connect_timeout=15)


def descrever_conexao(conn: psycopg.Connection) -> str:
    """Host e banco, sem usuário nem senha."""
    return f"{conn.info.host or 'socket'}/{conn.info.dbname}"


def carregar_produtos(
    conn: psycopg.Connection,
    categoria: str | None = None,
    loja: str | None = None,
    limite: int | None = None,
) -> list[OfferResult]:
    """Produtos ativos do catálogo, na ordem de cadastro, com os filtros opcionais aplicados."""
    sql = (
        "SELECT id, categoria, marca, produto, loja, link, tipo, qtd_unidades, conteudo_quantidade, conteudo_unidade, "
        "preco_min_valido, preco_max_valido, palavras_obrigatorias, palavras_proibidas "
        "FROM produtos WHERE ativo ORDER BY id"
    )
    itens: list[OfferResult] = []
    cf = normalize_match_text(categoria) if categoria else ""
    lf = normalize_match_text(loja) if loja else ""
    with conn.cursor() as cur:
        cur.execute(sql)
        for r in cur.fetchall():
            if cf and cf not in normalize_match_text(r[1]):
                continue
            if lf and lf not in normalize_match_text(r[4]):
                continue
            itens.append(
                OfferResult(
                    produto_id=int(r[0]), categoria=r[1], marca=r[2] or "", produto=r[3], loja=r[4], link=r[5],
                    tipo=r[6], qtd_unidades=max(1, int(r[7])), conteudo_quantidade=Decimal(r[8]), conteudo_unidade=r[9],
                    preco_min_valido=Decimal(r[10]), preco_max_valido=Decimal(r[11]) if r[11] is not None else None,
                    palavras_obrigatorias=[str(x) for x in (r[12] or [])],
                    palavras_proibidas=[str(x) for x in (r[13] or [])],
                )
            )
    return itens[:limite] if limite else itens


def ultimos_precos_validos(conn: psycopg.Connection) -> dict[int, Decimal]:
    """Último preço válido de cada produto (base da quarentena)."""
    with conn.cursor() as cur:
        cur.execute(
            "SELECT DISTINCT ON (produto_id) produto_id, preco_brl FROM vw_leituras_validas "
            "ORDER BY produto_id, coletado_em DESC, id DESC"
        )
        return {int(r[0]): Decimal(r[1]) for r in cur.fetchall()}


def aplicar_quarentena(resultados: list[OfferResult], ultimos: dict[int, Decimal]) -> int:
    """Marca como QUARENTENA as leituras com variação brusca (-35% ou +120%) sobre a última válida. Devolve quantas."""
    n = 0
    for r in resultados:
        if not (r.is_valid_price and r.preco):
            continue
        anomala, var = eh_variacao_anomala(r.preco, ultimos.get(r.produto_id))
        if anomala:
            r.status_validacao = "QUARENTENA"
            r.avisos_qualidade.append(f"variacao_anomala:{var}%")
            n += 1
    return n


def gravar_coleta(
    conn: psycopg.Connection,
    resultados: list[OfferResult],
    origem: str,
    duracao_ms: int,
) -> dict[str, Any]:
    """Grava uma execução e uma leitura por produto em UMA transação. Aplica a quarentena antes de gravar."""
    with conn.transaction():
        ultimos = ultimos_precos_validos(conn)
        aplicar_quarentena(resultados, ultimos)
        lidos = sum(1 for r in resultados if r.is_valid_price)
        quarentena = sum(1 for r in resultados if r.status_validacao == "QUARENTENA")
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO execucoes (origem, total_itens, itens_lidos, itens_quarentena, duracao_ms) "
                "VALUES (%s, %s, %s, %s, %s) RETURNING id",
                (origem, len(resultados), lidos, quarentena, duracao_ms),
            )
            execucao_id = int(cur.fetchone()[0])
            for r in resultados:
                cur.execute(
                    "INSERT INTO leituras (execucao_id, produto_id, preco_brl, preco_unitario_brl, status_validacao, "
                    "disponivel, modalidade_preco, metodo, titulo_encontrado, link_encontrado, avisos) "
                    "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                    (
                        execucao_id, r.produto_id,
                        r.preco if r.preco and r.preco > 0 else None,
                        r.preco_por_unidade,
                        r.status_validacao, r.disponivel, r.modalidade_preco, r.metodo,
                        r.titulo_encontrado or None, r.link_encontrado or None,
                        Jsonb(list(r.avisos_qualidade)),
                    ),
                )
    return {"execucao_id": execucao_id, "itens_lidos": lidos, "itens_quarentena": quarentena}


def resumo_banco(conn: psycopg.Connection) -> dict[str, int]:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT (SELECT count(*) FROM produtos), (SELECT count(*) FROM produtos WHERE ativo), "
            "(SELECT count(*) FROM execucoes), (SELECT count(*) FROM leituras)"
        )
        a, b, c, d = cur.fetchone()
    return {"produtos": a, "produtos_ativos": b, "execucoes": c, "leituras": d}
