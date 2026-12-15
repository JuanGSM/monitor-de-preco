"""Teste: a aba Shopping do Google, aberta a partir do GitHub Actions, devolve ofertas da Shopee com preço?
Só buscas genéricas, sem login e sem dados pessoais."""
import asyncio, json, re, time
from urllib.parse import quote_plus

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
CONSULTAS = [
    "shampoo anticaspa clear men 400ml",
    "areia de mandioca gatos 4kg",
    "fio dental oral-b",
]
PRECO = re.compile(r"R\$\s*\d[\d\.]*,\d{2}")
SINAIS = ("captcha", "unusual traffic", "tráfego incomum", "não sou um robô", "sorry/index", "consent", "antes de continuar")


def anota(nome, dados):
    print(f"::notice title={nome}::{json.dumps(dados, ensure_ascii=False)}", flush=True)


async def main():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage",
                                                               "--disable-blink-features=AutomationControlled"])
        ctx = await browser.new_context(user_agent=UA, locale="pt-BR", viewport={"width": 1280, "height": 900})
        for i, q in enumerate(CONSULTAS, 1):
            for variante, termo in (("com_shopee", q + " shopee"), ("sem_filtro", q)):
                page = await ctx.new_page()
                url = f"https://www.google.com.br/search?tbm=shop&hl=pt-BR&gl=br&q={quote_plus(termo)}"
                t0 = time.time()
                try:
                    resp = await page.goto(url, wait_until="domcontentloaded", timeout=25000)
                    await asyncio.sleep(3)
                    corpo = await page.inner_text("body")
                    tl = (corpo[:5000] + " " + page.url).lower()
                    anota(f"google_{i}_{variante}", {
                        "status": resp.status if resp else None, "url_final": page.url[:110],
                        "titulo": (await page.title())[:70], "texto_bytes": len(corpo),
                        "precos": len(PRECO.findall(corpo)), "exemplos": PRECO.findall(corpo)[:3],
                        "menciona_shopee": corpo.lower().count("shopee"),
                        "sinais": [s for s in SINAIS if s in tl][:4], "seg": round(time.time() - t0, 1)})
                except Exception as e:
                    anota(f"google_{i}_{variante}", {"erro": str(e)[:150]})
                await page.close()
                await asyncio.sleep(2)
        await browser.close()

asyncio.run(main())
