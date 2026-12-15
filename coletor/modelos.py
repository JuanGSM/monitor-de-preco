"""Modelo de dados do coletor."""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_UP
from typing import Any


@dataclass
class OfferResult:
    """Um produto do catálogo e o resultado da leitura de preço de uma coleta."""

    produto_id: int
    categoria: str
    marca: str
    produto: str
    loja: str
    link: str
    tipo: str = "Unitario"
    qtd_unidades: int = 1
    conteudo_quantidade: Decimal = Decimal("1")
    conteudo_unidade: str = "un"
    preco_min_valido: Decimal = Decimal("1")
    preco_max_valido: Decimal | None = None
    palavras_obrigatorias: list[str] = field(default_factory=list)
    palavras_proibidas: list[str] = field(default_factory=list)

    # Resultado da leitura
    preco: Decimal | None = None
    metodo: str = "falha"
    disponivel: bool = True
    modalidade_preco: str = "regular"
    status_validacao: str = "FALHA"  # OK | QUARENTENA | INDISPONIVEL | FALHA
    duracao_ms: int = 0
    titulo_encontrado: str = ""
    link_encontrado: str = ""
    avisos_qualidade: list[str] = field(default_factory=list)
    tentativas: list[dict[str, Any]] = field(default_factory=list)

    @property
    def is_valid_price(self) -> bool:
        return self.status_validacao == "OK" and self.disponivel and self.preco is not None and self.preco > 0

    @property
    def preco_por_unidade(self) -> Decimal | None:
        """Preço dividido pela quantidade de unidades do kit (só para leituras válidas)."""
        if not self.is_valid_price or self.preco is None:
            return None
        return (self.preco / Decimal(max(1, self.qtd_unidades))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def interleave_by_store(items: list[OfferResult]) -> list[OfferResult]:
    """Alterna as lojas na fila para não bater várias vezes seguidas no mesmo site."""
    buckets: dict[str, list[OfferResult]] = defaultdict(list)
    for it in items:
        buckets[it.loja].append(it)
    out: list[OfferResult] = []
    keys = list(buckets.keys())
    while any(buckets[k] for k in keys):
        for k in keys:
            if buckets[k]:
                out.append(buckets[k].pop(0))
    return out
