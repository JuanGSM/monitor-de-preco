"""Validação e normalização de preços e títulos (lógica de pesquisa preservada do coletor v2.9)."""
from __future__ import annotations

import re
import unicodedata
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any
from urllib.parse import urlparse

# Linhas de texto que parecem preço mas não são (parcelas, frete, desconto, preço por kg...)
BAD_PRICE_LINE_RE = re.compile(
    r"(?i)(\b\d{1,2}\s*x\s*(?:de\s*)?r\$|parcel|juros|frete|entrega|economize|desconto|cupom|cashback|pontos|/\s*(?:kg|g|l|ml|un))"
)
BRL_RE = re.compile(r"R\$\s*([\d\.\s]+(?:,\d{2})?)")


def brl_to_decimal(raw: str | float | int | Decimal | None) -> Decimal | None:
    if raw is None:
        return None
    if isinstance(raw, Decimal):
        return raw.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if raw > 0 else None
    if isinstance(raw, (int, float)):
        return Decimal(str(raw)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if raw > 0 else None
    s = re.sub(r"[^\d.,]", "", str(raw).strip())
    if not s:
        return None
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".") if s.rfind(",") > s.rfind(".") else s.replace(",", "")
    elif "," in s:
        s = s.replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(\.\d{3})+", s):
        s = s.replace(".", "")
    try:
        v = Decimal(s).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        return v if v > 0 else None
    except InvalidOperation:
        return None


def fmt_ptbr(value: Decimal | float | None) -> str:
    if value is None:
        return "—"
    return f"R$ {float(value):,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")



def domain_of(url: str) -> str:
    return (urlparse(url).hostname or "").lower()




def normalize_match_text(text: str) -> str:
    s = unicodedata.normalize("NFKD", str(text or "")).encode("ascii", "ignore").decode("ascii").lower()
    s = re.sub(r"(\d),(\d)", r"\1.\2", s)
    return re.sub(r"\s+", " ", s).strip()


def is_search_url(url: str) -> bool:
    u = str(url or "").lower()
    host = domain_of(u)
    path = urlparse(u).path
    return (
        host.startswith("lista.mercadolivre.com.br")
        or any(tok in path for tok in ("/search", "/busca", "/pesquisa"))
        or (path == "/s" and "k=" in u)
        or any(q in u for q in ("?q=", "?w=", "?terms=", "?keyword="))
    )


def validate_price_bounds(val: Decimal | None, pmin: Decimal, pmax: Decimal | None) -> tuple[bool, str]:
    if val is None or val <= 0:
        return False, "preco_invalido"
    if val < pmin:
        return False, f"abaixo_do_minimo ({fmt_ptbr(val)} < {fmt_ptbr(pmin)})"
    if pmax is not None and val > pmax:
        return False, f"acima_do_maximo ({fmt_ptbr(val)} > {fmt_ptbr(pmax)})"
    return True, ""


def validate_title_variant(title: str, obrig: list[str], proib: list[str]) -> tuple[bool, str]:
    tn = normalize_match_text(title)
    if not tn:
        return True, ""
    for w in proib:
        wn = normalize_match_text(w)
        if wn and wn in tn:
            return False, f"termo_proibido:{w}"
    for w in obrig:
        wn = normalize_match_text(w)
        if not wn:
            continue
        if wn in tn:
            continue
        if wn == "10.1" and ("10.1" in tn or "10kg" in tn or "10 kg" in tn):
            continue
        if wn.endswith("ml") and wn[:-2] in tn:
            continue
        return False, f"falta_termo:{w}"
    return True, ""




def extract_scoped_price_regex(text: str, pmin: Decimal, pmax: Decimal | None) -> tuple[Decimal | None, list[str]]:
    clean_lines = [ln for ln in str(text or "").splitlines() if not BAD_PRICE_LINE_RE.search(ln)]
    matches = BRL_RE.findall("\n".join(clean_lines))
    valid: list[Decimal] = []
    for m in matches:
        val = brl_to_decimal(m)
        ok, _ = validate_price_bounds(val, pmin, pmax)
        if ok and val is not None:
            valid.append(val)
    return (min(valid) if valid else None), matches[:5]




# --- Quarentena: variação brusca em relação à última leitura válida não entra como preço confiável ---
QUEDA_QUARENTENA_PCT = Decimal("-35.0")
ALTA_QUARENTENA_PCT = Decimal("120.0")


def variacao_pct(atual: Decimal, anterior: Decimal) -> Decimal:
    """Variação percentual de `atual` sobre `anterior`, com 2 casas (arredondamento comercial)."""
    return ((atual - anterior) / anterior * Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def eh_variacao_anomala(atual: Decimal, anterior: Decimal | None) -> tuple[bool, Decimal | None]:
    """True quando o preço caiu 35% ou mais, ou subiu 120% ou mais, desde a última leitura válida."""
    if anterior is None or anterior <= 0:
        return False, None
    var = variacao_pct(atual, anterior)
    return (var <= QUEDA_QUARENTENA_PCT or var >= ALTA_QUARENTENA_PCT), var
