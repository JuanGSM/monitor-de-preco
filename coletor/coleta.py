"""Orquestra uma coleta: fase 1 (HTTP em paralelo), fase 2 (Chromium) e gravação no banco."""
from __future__ import annotations

import asyncio
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import requests

from .db import carregar_produtos, conectar, descrever_conexao, gravar_coleta
from .http_fetch import HEADERS, fetch_http_fast
from .modelos import OfferResult, interleave_by_store
from .validacao import fmt_ptbr, validate_price_bounds

LOGS_DIR = Path(__file__).resolve().parent / "logs"
log = logging.getLogger("coletor")


def _ler_por_http(session: requests.Session, item: OfferResult) -> OfferResult:
    t0 = time.perf_counter()
    val, metodo, disponivel = fetch_http_fast(session, item)
    item.duracao_ms = int((time.perf_counter() - t0) * 1000)
    if not disponivel:
        item.disponivel, item.status_validacao, item.metodo = False, "INDISPONIVEL", "indisponivel"
    elif val is not None:
        ok, erro = validate_price_bounds(val, item.preco_min_valido, item.preco_max_valido)
        item.preco, item.metodo = val, metodo
        item.status_validacao = "OK" if ok else "QUARENTENA"
        if not ok:
            item.avisos_qualidade.append(erro)
    return item


def coletar_precos(itens: list[OfferResult], workers: int = 3) -> None:
    """Preenche o preço de cada item. Fase 1: HTTP leve; o que sobrar vai para o Chromium (fase 2)."""
    itens[:] = interleave_by_store(itens)
    session = requests.Session()
    session.headers.update(HEADERS)
    pendentes: list[OfferResult] = []

    with ThreadPoolExecutor(max_workers=8) as ex:
        futuros = [ex.submit(_ler_por_http, session, it) for it in itens]
        for fut in as_completed(futuros):
            it = fut.result()
            if it.status_validacao == "FALHA":
                pendentes.append(it)
            else:
                log.info("[HTTP %s] %s | %s -> %s", it.metodo, it.loja, it.produto[:42], fmt_ptbr(it.preco))

    if pendentes:
        log.info("Abrindo o Chromium para %d itens restantes...", len(pendentes))
        try:
            from .navegador import run_playwright_batch

            asyncio.run(run_playwright_batch(interleave_by_store(pendentes), workers=workers))
        except Exception as exc:  # navegador indisponível: os itens ficam como FALHA, o resto segue
            log.error("Chromium não pôde ser usado: %s", str(exc)[:200])
        for it in pendentes:
            log.info("[%s] %s | %s -> %s (%dms)", it.status_validacao, it.loja, it.produto[:42], fmt_ptbr(it.preco), it.duracao_ms)


def montar_resumo(itens: list[OfferResult], origem: str, duracao_ms: int, gravacao: dict[str, Any] | None) -> dict[str, Any]:
    por_loja: dict[str, dict[str, int]] = {}
    for r in itens:
        d = por_loja.setdefault(r.loja, {"total": 0, "ok": 0, "quarentena": 0, "indisponivel": 0, "falha": 0})
        d["total"] += 1
        chave = {"OK": "ok", "QUARENTENA": "quarentena", "INDISPONIVEL": "indisponivel"}.get(r.status_validacao, "falha")
        d[chave] += 1
    return {
        "iniciado_em": datetime.now().isoformat(timespec="seconds"),
        "origem": origem,
        "duracao_ms": duracao_ms,
        "total_itens": len(itens),
        "itens_ok": sum(1 for r in itens if r.status_validacao == "OK"),
        "por_loja": por_loja,
        "gravado": gravacao,
        "itens": [
            {
                "produto": r.produto[:60], "loja": r.loja, "status": r.status_validacao,
                "preco": float(r.preco) if isinstance(r.preco, Decimal) else None,
                "metodo": r.metodo, "avisos": r.avisos_qualidade,
            }
            for r in itens
        ],
    }


def executar(
    origem: str = "AGENDADA",
    categoria: str | None = None,
    loja: str | None = None,
    limite: int | None = None,
    workers: int = 3,
    dry_run: bool = False,
) -> dict[str, Any]:
    """Uma coleta completa. Lança RuntimeError/psycopg.Error só para problemas de configuração ou de banco."""
    inicio = time.perf_counter()
    conn = conectar()
    try:
        log.info("Conectado em %s", descrever_conexao(conn))
        itens = carregar_produtos(conn, categoria, loja, limite)
        if not itens:
            log.warning("Nenhum produto ativo no catálogo (com os filtros dados). Nada a coletar.")
            return montar_resumo([], origem, 0, None)
        log.info("Coleta com %d produtos | workers=%d | dry_run=%s", len(itens), workers, dry_run)
        coletar_precos(itens, workers)
        duracao_ms = int((time.perf_counter() - inicio) * 1000)
        gravacao = None if dry_run else gravar_coleta(conn, itens, origem, duracao_ms)
    finally:
        conn.close()
    resumo = montar_resumo(itens, origem, duracao_ms, gravacao)
    LOGS_DIR.mkdir(parents=True, exist_ok=True)
    arquivo = LOGS_DIR / f"resumo_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    arquivo.write_text(json.dumps(resumo, ensure_ascii=False, indent=1), encoding="utf-8")
    log.info("Concluído em %.1fs | OK: %d/%d | resumo: %s", duracao_ms / 1000, resumo["itens_ok"], len(itens), arquivo.name)
    return resumo
