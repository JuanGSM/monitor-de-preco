"""Teste 3: os agregadores de preço Zoom e Buscapé, abertos normalmente a partir do GitHub Actions,
listam ofertas com preço (e da Shopee)? Só buscas genéricas, sem login e sem dados pessoais."""
import asyncio, json, re, time
from urllib.parse import quote_plus

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
CONSULTAS = ["shampoo anticaspa clear men 400ml", "areia de mandioca gatos 4kg", "fio dental oral-b"]
PRECO = re.compile(r"R\$\s*\d[\d\.]*,\d{2}")
SINAIS = ("captcha", "unusual traffic", "tráfego incomum", "verify", "robô", "access denied", "acesso negado", "just a moment")


def anota(nome, dados):
    print(f"::notice title={nome}::{json.dumps(dados, ensure_ascii=False)}", flush=True)


async def main():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = await b.new_context(user_agent=UA, locale="pt-BR", viewport={"width": 1280, "height": 900})
        for i, q in enumerate(CONSULTAS, 1):
            for site, base in (("zoom", "https://www.zoom.com.br/search?q="), ("buscape", "https://www.buscape.com.br/search?q=")):
                page = await ctx.new_page()
                t0 = time.time()
                try:
                    resp = await page.goto(base + quote_plus(q), wait_until="domcontentloaded", timeout=30000)
                    await asyncio.sleep(4)
                    corpo = await page.inner_text("body")
                    tl = (corpo[:5000] + " " + await page.title() + " " + page.url).lower()
                    anota(f"{site}_{i}", {"status": resp.status if resp else None, "url_final": page.url[:100],
                                          "titulo": (await page.title())[:60], "texto_bytes": len(corpo),
                                          "precos": len(PRECO.findall(corpo)), "exemplos": PRECO.findall(corpo)[:3],
                                          "shopee_no_texto": corpo.lower().count("shopee"),
                                          "sinais": [s for s in SINAIS if s in tl][:4], "seg": round(time.time() - t0, 1)})
                except Exception as e:
                    anota(f"{site}_{i}", {"erro": str(e)[:140]})
                await page.close()
                await asyncio.sleep(2)
        await b.close()

asyncio.run(main())
