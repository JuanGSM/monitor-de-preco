"""Fase 2: Chromium (Playwright) em paralelo para as lojas que não respondem por HTTP (Amazon sempre passa por aqui).

Navegador comum, sem perfil salvo e sem login. Imagens, fontes e rastreadores são bloqueados para ser rápido."""
from __future__ import annotations

import asyncio
import random
import time
from collections import defaultdict
from decimal import Decimal
from typing import Any
from urllib.parse import urljoin

from .modelos import OfferResult
from .validacao import (
    extract_scoped_price_regex,
    domain_of,
    is_search_url,
    normalize_match_text,
    validate_price_bounds,
    validate_title_variant,
)
from .http_fetch import HEADERS, extract_jsonld_price

PW_TIMEOUT_MS = 18000
BLOCKED_RESOURCE_TYPES = {"image", "media", "font", "texttrack"}
BLOCKED_URL_FRAGMENTS = (
    "google-analytics", "googletagmanager", "doubleclick", "facebook.net",
    "hotjar", "clarity.ms", "tiktok.com", "bing.com/bat", "newrelic", "sentry.io",
)

# Seletores dos cartões de produto nas páginas de busca de cada loja
SEARCH_CARD_SELECTORS: dict[str, list[str]] = {
    "mercadolivre.com.br": ["li.ui-search-layout__item", "div.poly-card", "div.ui-search-result__wrapper"],
    "amazon.com.br": ["div[data-component-type='s-search-result'][data-asin]"],
    "cobasi.com.br": ["div[class*='ProductCard']", "article[class*='product']", "div[data-testid*='product-card']"],
    "petz.com.br": ["li.liProduct", "div.product-card", "article[class*='product']"],
    "petlove.com.br": ["div[data-testid='product-card']", "article[class*='product']", "div.catalog-item"],
    "agrosolo.com.br": ["div.product-item", "li.product-item", "article.product-card", "div[class*='vtex-product-summary']"],
    "drogaraia.com.br": ["article", "div[data-testid='product-card']", "div[class*='ProductCard']"],
    "drogasil.com.br": ["article", "div[data-testid='product-card']", "div[class*='ProductCard']"],
    "ultrafarma.com.br": ["div.product-item", "div.produto-item", "li.product", "article.product", "div.card-produto"],
}

OOS_PATTERNS = (
    "produto indisponível", "produto indisponivel", "fora de estoque",
    "sem estoque", "avise-me quando chegar", "temporariamente esgotado", "anúncio pausado",
)

SEARCH_CARDS_JS = """
(selectors) => {
  let nodes = [];
  for (const sel of selectors) {
    try {
      const found = Array.from(document.querySelectorAll(sel));
      if (found.length >= 2) { nodes = found.slice(0, 40); break; }
    } catch (e) {}
  }
  return nodes.map((el) => {
    const tEl = el.querySelector("h2, h3, h4, a[title], [class*='title'], [class*='name'], [data-testid*='name']");
    const aEl = el.tagName === 'A' ? el : el.querySelector("a[href]");
    const title = (tEl ? (tEl.getAttribute("title") || tEl.innerText) : (aEl ? aEl.getAttribute("title") : "")) || "";
    const href = aEl ? (aEl.getAttribute("href") || "") : "";
    return { title: title.trim(), href: href.trim(), text: (el.innerText || "").slice(0, 700) };
  });
}
"""


async def _block_heavy_routes(route: Any) -> None:
    req = route.request
    if req.resource_type in BLOCKED_RESOURCE_TYPES or any(f in req.url.lower() for f in BLOCKED_URL_FRAGMENTS):
        await route.abort()
    else:
        await route.continue_()


async def _scrape_one_playwright(
    context: Any,
    entry: OfferResult,
    domain_lock: asyncio.Lock,
    ml_state: dict[str, int],
) -> None:
    t0 = time.perf_counter()
    dom = domain_of(entry.link)
    search_mode = is_search_url(entry.link)

    if "mercadolivre.com.br" in dom and ml_state.get("blocks", 0) >= 2:
        entry.avisos_qualidade.append("circuit_breaker_ml_ativo")
        entry.duracao_ms = int((time.perf_counter() - t0) * 1000)
        return

    async with domain_lock:
        page = await context.new_page()
        try:
            await page.route("**/*", _block_heavy_routes)

            resp = await page.goto(entry.link, wait_until="domcontentloaded", timeout=PW_TIMEOUT_MS)
            http_status = resp.status if resp else None

            # Espera inteligente curta pelo primeiro seletor da loja (bem mais rápido que sleep cego)
            dom_sels = [s for k, sels in SEARCH_CARD_SELECTORS.items() if k in dom for s in sels]
            if dom_sels:
                try:
                    await page.wait_for_selector(dom_sels[0], timeout=3800)
                except Exception:
                    await asyncio.sleep(1.0)
            else:
                await asyncio.sleep(0.9)

            if "mercadolivre.com.br" in dom and ("account-verification" in page.url or http_status in (403, 429)):
                ml_state["blocks"] = ml_state.get("blocks", 0) + 1
                entry.avisos_qualidade.append(f"bloqueio_ml_http_{http_status}")
                return

            # 1) Modo Busca via avaliação em lote dos cards
            if search_mode:
                sels = dom_sels + ["article", "li[class*='product']", "div[class*='product-card']", "div[class*='ProductCard']"]
                cards = await page.evaluate(SEARCH_CARDS_JS, sels)
                strict, relaxed = [], []
                brand_n = normalize_match_text(entry.marca)
                for c in (cards or []):
                    raw_t = str(c.get("text") or "")
                    title = str(c.get("title") or "").strip() or (raw_t.splitlines()[0][:140] if raw_t else "")
                    if not title:
                        continue
                    tn = normalize_match_text(raw_t)
                    if any(tok in tn for tok in ("indisponivel", "esgotado", "avise-me", "sem estoque")):
                        continue
                    _, forb = validate_title_variant(f"{title} {raw_t[:180]}", [], entry.palavras_proibidas)
                    if forb:
                        continue
                    price, _ = extract_scoped_price_regex(raw_t, entry.preco_min_valido, entry.preco_max_valido)
                    if price is None:
                        continue
                    full_href = urljoin(page.url, str(c.get("href") or "")) if c.get("href") else entry.link
                    ok_t, _ = validate_title_variant(title, entry.palavras_obrigatorias, entry.palavras_proibidas)
                    if ok_t:
                        strict.append((price, title, full_href))
                    elif brand_n and brand_n in normalize_match_text(title):
                        relaxed.append((price, title, full_href))

                pool = strict or relaxed
                if pool:
                    pool.sort(key=lambda x: x[0])
                    entry.preco, entry.titulo_encontrado, entry.link_encontrado = pool[0][0], pool[0][1][:160], pool[0][2]
                    entry.metodo = "playwright_busca" if strict else "playwright_busca_flex"
                    entry.status_validacao = "OK"
                    entry.tentativas.append({"camada": entry.metodo, "resultado": "ok", "cards": len(cards or []), "valor": float(entry.preco)})
                    return

            # 2) Fallback PDP / texto visível
            html_content = await page.content()
            body_text = await page.inner_text("body")
            if not search_mode and any(p in body_text.lower() for p in OOS_PATTERNS):
                entry.disponivel, entry.status_validacao, entry.metodo = False, "INDISPONIVEL", "indisponivel"
                return
            val, _ = extract_jsonld_price(html_content)
            if val is None:
                val, _ = extract_scoped_price_regex(body_text[:12000], entry.preco_min_valido, entry.preco_max_valido)
            if val is not None:
                ok_b, err = validate_price_bounds(val, entry.preco_min_valido, entry.preco_max_valido)
                entry.preco, entry.metodo = val, "playwright_fallback"
                entry.status_validacao = "OK" if ok_b else "QUARENTENA"
                if not ok_b:
                    entry.avisos_qualidade.append(err)
            else:
                entry.avisos_qualidade.append(f"nao_encontrado_http_{http_status}")
        except Exception as exc:
            entry.avisos_qualidade.append(f"erro_pw:{str(exc)[:80]}")
        finally:
            try:
                await page.close()
            except Exception:
                pass
            entry.duracao_ms = int((time.perf_counter() - t0) * 1000)
            await asyncio.sleep(random.uniform(0.35, 0.75))


async def run_playwright_batch(entries: list[OfferResult], workers: int) -> None:
    """Abre um Chromium comum (sem perfil salvo) e lê os itens com até `workers` abas, uma por vez por domínio."""
    if not entries:
        return
    from playwright.async_api import async_playwright

    domain_locks: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)
    sem = asyncio.Semaphore(max(1, min(workers, 6)))
    ml_state = {"blocks": 0}

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = await browser.new_context(
            user_agent=HEADERS["User-Agent"],
            viewport={"width": 1280, "height": 800},
            locale="pt-BR",
            timezone_id="America/Sao_Paulo",
        )

        async def _worker(item: OfferResult) -> None:
            async with sem:
                await _scrape_one_playwright(ctx, item, domain_locks[domain_of(item.link)], ml_state)

        try:
            await asyncio.gather(*[_worker(it) for it in entries])
        finally:
            await ctx.close()
            await browser.close()
