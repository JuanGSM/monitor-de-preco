"""Integração com um Postgres de teste (schema de db/schema.sql já aplicado). Pula se não houver banco."""
import os
from decimal import Decimal

import psycopg
import pytest

from coletor import db
from coletor.modelos import OfferResult

URL = os.getenv("TEST_DATABASE_URL", "postgresql://postgres@/mp?host=/tmp&port=55432")
PREFIXO = "https://teste.invalid/"


@pytest.fixture()
def conn():
    try:
        c = psycopg.connect(URL, connect_timeout=3)
    except psycopg.OperationalError:
        pytest.skip("Postgres de teste indisponível")
    ids: list[int] = []
    yield c, ids
    c.rollback()
    with c.cursor() as cur:
        cur.execute("DELETE FROM produtos WHERE link LIKE %s", (PREFIXO + "%",))   # leituras saem em cascata
        if ids:
            cur.execute("DELETE FROM execucoes WHERE id = ANY(%s)", (ids,))
    c.commit()
    c.close()


def _cadastrar(c, n=3):
    with c.cursor() as cur:
        for i in range(1, n + 1):
            cur.execute(
                "INSERT INTO produtos (categoria, marca, produto, loja, qtd_unidades, link, preco_min_valido, preco_max_valido, "
                "palavras_obrigatorias, palavras_proibidas, ativo) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)",
                ("Teste", "M", f"Produto {i}", "Amazon Brasil" if i % 2 else "Mercado Livre", i, f"{PREFIXO}{i}",
                 1, 500, psycopg.types.json.Jsonb(["a"]), psycopg.types.json.Jsonb(["b"]), i != 3),
            )
    c.commit()


def _precos(itens, valores):
    for it, v in zip(itens, valores):
        it.preco, it.status_validacao, it.metodo = Decimal(v), "OK", "teste"


def test_carrega_so_ativos_e_aplica_filtros(conn):
    c, _ = conn
    _cadastrar(c)
    itens = [i for i in db.carregar_produtos(c) if i.link.startswith(PREFIXO)]
    assert [i.produto for i in itens] == ["Produto 1", "Produto 2"]   # o 3 está inativo
    assert itens[0].palavras_obrigatorias == ["a"] and itens[0].palavras_proibidas == ["b"]
    assert all(i.loja == "Amazon Brasil" for i in db.carregar_produtos(c, loja="amazon") if i.link.startswith(PREFIXO))
    assert len([i for i in db.carregar_produtos(c, categoria="teste", limite=1)]) == 1


def test_grava_duas_coletas_e_poe_queda_brusca_em_quarentena(conn):
    c, ids = conn
    _cadastrar(c)
    itens = [i for i in db.carregar_produtos(c) if i.link.startswith(PREFIXO)]

    _precos(itens, ["100.00", "50.00"])
    r1 = db.gravar_coleta(c, itens, "MANUAL", 1234)
    ids.append(r1["execucao_id"])
    assert r1["itens_lidos"] == 2 and r1["itens_quarentena"] == 0

    segunda = [i for i in db.carregar_produtos(c) if i.link.startswith(PREFIXO)]
    _precos(segunda, ["40.00", "49.00"])        # produto 1: queda de 60%; produto 2: queda de 2%
    r2 = db.gravar_coleta(c, segunda, "AGENDADA", 999)
    ids.append(r2["execucao_id"])
    assert r2["itens_quarentena"] == 1 and r2["itens_lidos"] == 1
    assert "variacao_anomala:-60.00%" in segunda[0].avisos_qualidade

    with c.cursor() as cur:
        cur.execute("SELECT origem, total_itens, itens_lidos, itens_quarentena, duracao_ms FROM execucoes WHERE id = %s", (r2["execucao_id"],))
        assert cur.fetchone() == ("AGENDADA", 2, 1, 1, 999)
        cur.execute("SELECT status_validacao, preco_brl, preco_unitario_brl FROM leituras WHERE execucao_id = %s ORDER BY produto_id",
                    (r2["execucao_id"],))
        assert cur.fetchall() == [("QUARENTENA", Decimal("40.00"), None), ("OK", Decimal("49.00"), Decimal("24.50"))]
        cur.execute("SELECT count(*) FROM leituras WHERE produto_id = ANY(%s)", ([i.produto_id for i in itens],))
        assert cur.fetchone()[0] == 4
        # a quarentena não vira "último preço válido": a situação continua com o preço da 1ª coleta para o produto 1
        cur.execute("SELECT preco_atual_brl, sinal FROM vw_situacao WHERE produto_id = %s", (itens[0].produto_id,))
        assert cur.fetchone()[0] == Decimal("100.00")


def test_falha_de_leitura_e_gravada_sem_preco(conn):
    c, ids = conn
    _cadastrar(c)
    itens = [i for i in db.carregar_produtos(c) if i.link.startswith(PREFIXO)]
    r = db.gravar_coleta(c, itens, "MANUAL", 10)      # nenhum preço lido: status FALHA
    ids.append(r["execucao_id"])
    with c.cursor() as cur:
        cur.execute("SELECT status_validacao, preco_brl FROM leituras WHERE execucao_id = %s", (r["execucao_id"],))
        assert cur.fetchall() == [("FALHA", None), ("FALHA", None)]
