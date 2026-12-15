"""Fase 1: leitura por HTTP leve (API do Mercado Livre, __NEXT_DATA__, JSON-LD), sem abrir navegador."""
from __future__ import annotations

import json
import re
from decimal import Decimal
from typing import Any
from urllib.parse import quote_plus, unquote, urljoin, urlparse

import requests

from .modelos import OfferResult
from .validacao import (
    brl_to_decimal,
    domain_of,
    is_search_url,
    normalize_match_text,
    validate_price_bounds,
    validate_title_variant,
)

HTTP_TIMEOUT = 10

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8",
}

# A Amazon não responde bem a HTTP simples (503): vai direto para o navegador.
DOMAINS_SKIP_HTTP_SEARCH = ("amazon.com.br",)


def _walk_json_products(node: Any, out: list[tuple[str, Any, str]]) -> None:
    """Coleta pares (nome, preco, url) de estruturas __NEXT_DATA__ / JSON-LD."""
    if isinstance(node, list):
        for x in node[:80]:
            _walk_json_products(x, out)
    elif isinstance(node, dict):
        name = node.get("name") or node.get("title") or node.get("productName")
        price = node.get("price") or node.get("valueTo") or node.get("salePrice") or node.get("lowPrice")
        if isinstance(node.get("offers"), dict):
            price = price or node["offers"].get("price") or node["offers"].get("lowPrice")
        elif isinstance(node.get("offers"), list) and node["offers"] and isinstance(node["offers"][0], dict):
            price = price or node["offers"][0].get("price")
        url = node.get("url") or node.get("urlKey") or node.get("link") or node.get("permalink") or ""
        if isinstance(name, str) and price is not None:
            out.append((name, price, str(url)))
        for v in node.values():
            if isinstance(v, (dict, list)):
                _walk_json_products(v, out)


def extract_jsonld_price(html_str: str) -> tuple[Decimal | None, bool]:
    for m in re.finditer(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html_str, re.S | re.I):
        try:
            data = json.loads(m.group(1))
        except Exception:
            continue
        items: list[tuple[str, Any, str]] = []
        _walk_json_products(data, items)
        for _, raw_p, _ in items:
            v = brl_to_decimal(raw_p)
            if v:
                avail = "outofstock" not in m.group(1).lower()
                return v, avail
    return None, True


def extract_next_data_price(html_str: str) -> Decimal | None:
    m = re.search(r'<script[^>]+id=["\']__NEXT_DATA__["\'][^>]*>(.*?)</script>', html_str, re.S)
    if not m:
        return None
    try:
        items: list[tuple[str, Any, str]] = []
        _walk_json_products(json.loads(m.group(1)), items)
        for _, raw_p, _ in items:
            v = brl_to_decimal(raw_p)
            if v:
                return v
    except Exception:
        pass
    return None


def fetch_mercadolivre_search_api(session: requests.Session, entry: OfferResult) -> tuple[Decimal | None, str, bool]:
    slug = urlparse(entry.link).path.strip("/").replace("-", " ")
    q = unquote(slug) if slug and "lista.mercadolivre" in domain_of(entry.link) else entry.produto
    try:
        r = session.get(
            f"https://api.mercadolibre.com/sites/MLB/search?q={quote_plus(q)}&limit=25&condition=new",
            timeout=HTTP_TIMEOUT,
        )
        if r.status_code != 200:
            entry.tentativas.append({"camada": "api_ml_busca", "http": r.status_code})
            return None, "falha", True
        strict, relaxed = [], []
        brand_n = normalize_match_text(entry.marca)
        for it in r.json().get("results") or []:
            if (it.get("available_quantity") or 0) <= 0:
                continue
            val = brl_to_decimal(it.get("price"))
            ok_b, _ = validate_price_bounds(val, entry.preco_min_valido, entry.preco_max_valido)
            if not ok_b or val is None:
                continue
            title = str(it.get("title") or "")
            link = str(it.get("permalink") or entry.link)
            _, forb = validate_title_variant(title, [], entry.palavras_proibidas)
            if forb:
                continue
            ok_t, _ = validate_title_variant(title, entry.palavras_obrigatorias, entry.palavras_proibidas)
            if ok_t:
                strict.append((val, title, link))
            elif brand_n and brand_n in normalize_match_text(title):
                relaxed.append((val, title, link))
        pool = strict or relaxed
        if not pool:
            return None, "falha", True
        pool.sort(key=lambda x: x[0])
        entry.titulo_encontrado, entry.link_encontrado = pool[0][1][:160], pool[0][2]
        entry.tentativas.append({"camada": "api_ml_busca", "resultado": "ok", "candidatos": len(pool), "valor": float(pool[0][0])})
        return pool[0][0], "api_ml_busca", True
    except Exception as exc:
        entry.tentativas.append({"camada": "api_ml_busca", "erro": str(exc)[:80]})
        return None, "falha", True


def fetch_http_fast(session: requests.Session, entry: OfferResult) -> tuple[Decimal | None, str, bool]:
    """Tenta resolver busca ou PDP via HTTP leve (API ML, __NEXT_DATA__, JSON-LD) antes do Chromium."""
    dom = domain_of(entry.link)
    search_mode = is_search_url(entry.link)

    if "mercadolivre.com.br" in dom:
        if search_mode:
            return fetch_mercadolivre_search_api(session, entry)
        m = re.search(r"MLB-?(\d+)", entry.link, re.I)
        if m and "/p/" not in entry.link and "/up/" not in entry.link:
            try:
                r = session.get(f"https://api.mercadolibre.com/items/MLB{m.group(1)}", timeout=HTTP_TIMEOUT)
                if r.status_code == 200:
                    d = r.json()
                    avail = d.get("status") == "active" and (d.get("available_quantity") or 0) > 0
                    val = brl_to_decimal(d.get("price"))
                    if val:
                        entry.titulo_encontrado = str(d.get("title") or "")[:160]
                        entry.link_encontrado = str(d.get("permalink") or entry.link)
                        return val, "api_ml", avail
            except Exception:
                pass
        return None, "falha", True

    if any(skip in dom for skip in DOMAINS_SKIP_HTTP_SEARCH):
        return None, "falha", True

    try:
        r = session.get(entry.link, timeout=HTTP_TIMEOUT)
        if r.status_code != 200 or len(r.text) < 2000:
            return None, "falha", True
        body = r.text
    except Exception:
        return None, "falha", True

    if search_mode:
        # Extrai produtos estruturados de __NEXT_DATA__ (Droga Raia, Drogasil, etc.) ou JSON-LD
        candidates_raw: list[tuple[str, Any, str]] = []
        m_nd = re.search(r'<script[^>]+id=["\']__NEXT_DATA__["\'][^>]*>(.*?)</script>', body, re.S)
        if m_nd:
            try:
                _walk_json_products(json.loads(m_nd.group(1)), candidates_raw)
            except Exception:
                pass
        for m_ld in re.finditer(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', body, re.S | re.I):
            try:
                _walk_json_products(json.loads(m_ld.group(1)), candidates_raw)
            except Exception:
                pass

        strict, relaxed = [], []
        brand_n = normalize_match_text(entry.marca)
        for name, raw_p, rel_url in candidates_raw:
            val = brl_to_decimal(raw_p)
            if val is None:
                continue
            ok_b, _ = validate_price_bounds(val, entry.preco_min_valido, entry.preco_max_valido)
            if not ok_b:
                continue
            _, forb = validate_title_variant(name, [], entry.palavras_proibidas)
            if forb:
                continue
            full_url = urljoin(entry.link, rel_url) if rel_url else entry.link
            ok_t, _ = validate_title_variant(name, entry.palavras_obrigatorias, entry.palavras_proibidas)
            if ok_t:
                strict.append((val, name, full_url))
            elif brand_n and brand_n in normalize_match_text(name):
                relaxed.append((val, name, full_url))

        pool = strict or relaxed
        if pool:
            pool.sort(key=lambda x: x[0])
            entry.titulo_encontrado, entry.link_encontrado = pool[0][1][:160], pool[0][2]
            method = "http_next_data" if m_nd else "http_busca"
            entry.tentativas.append({"camada": method, "resultado": "ok", "candidatos": len(pool), "valor": float(pool[0][0])})
            return pool[0][0], method, True
        return None, "falha", True

    # Modo PDP direto
    val, avail = extract_jsonld_price(body)
    if val:
        return val, "http_jsonld", avail
    val = extract_next_data_price(body)
    if val:
        return val, "http_next_data", True
    return None, "falha", True

