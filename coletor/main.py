"""Linha de comando do coletor. Uso: python -m coletor [opções]  (a partir da raiz do repositório)."""
from __future__ import annotations

import argparse
import json
import logging
import sys

from . import coleta, db


def construir_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="coletor", description="Coletor de preços: lê o catálogo do Neon e grava as leituras.")
    p.add_argument("--categoria", help="Filtra por categoria (trecho do nome, ex.: 'Areia').")
    p.add_argument("--loja", help="Filtra por loja (trecho do nome, ex.: 'Amazon').")
    p.add_argument("--workers", type=int, default=3, help="Abas simultâneas do Chromium (padrão 3, máx. 6).")
    p.add_argument("--limite", type=int, help="Coleta só os N primeiros produtos (para testes).")
    p.add_argument("--origem", default="AGENDADA", choices=["AGENDADA", "MANUAL"], help="Origem registrada na execução.")
    p.add_argument("--dry-run", action="store_true", help="Coleta e mostra o resumo, mas não grava nada no banco.")
    p.add_argument("--testar-db", action="store_true", help="Só testa a conexão e mostra as contagens do banco.")
    return p


def main(argv: list[str] | None = None) -> int:
    args = construir_parser().parse_args(argv)
    logging.basicConfig(level=logging.INFO, stream=sys.stdout, format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")
    try:
        if args.testar_db:
            conn = db.conectar()
            try:
                print(f"[OK] Conectado em {db.descrever_conexao(conn)}: {json.dumps(db.resumo_banco(conn))}")
            finally:
                conn.close()
            return 0
        resumo = coleta.executar(
            origem=args.origem, categoria=args.categoria, loja=args.loja, limite=args.limite,
            workers=args.workers, dry_run=args.dry_run,
        )
        compacto = {k: v for k, v in resumo.items() if k != "itens"}
        print(json.dumps(compacto, ensure_ascii=False))
        return 0
    except Exception as exc:  # configuração ou banco: falha de verdade, o job precisa ficar vermelho
        logging.getLogger("coletor").error("Erro de configuração ou de banco: %s", exc)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
