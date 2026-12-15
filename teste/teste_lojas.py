"""Teste de viabilidade (sem login, sem dados pessoais): tenta ler páginas públicas de busca e produto
da Amazon BR e da Shopee BR a partir do GitHub Actions e relata o que aconteceu.
Resultado: anotações do job (::notice::) e resumo do job."""
import asyncio, json, os, re, sys, time

import requests

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
ALVOS = [
    ("amazon_busca_1", "https://www.amazon.com.br/s?k=shampoo+anticaspa+clear+men+400ml"),
    ("amazon_busca_2", "https://www.amazon.com.br/s?k=areia+de+mandioca+gatos+4kg"),
    ("amazon_busca_3", "https://www.amazon.com.br/s?k=fio+dental+oral-b"),
    ("shopee_busca_1", "https://shopee.com.br/search?keyword=shampoo%20anticaspa%20clear%20men"),
    ("shopee_busca_2", "https://shopee.com.br/search?keyword=areia%20de%20mandioca%20gatos"),
    ("shopee_busca_3", "https://shopee.com.br/search?keyword=fio%20dental%20oral-b"),
]
SINAIS = ("captcha", "robot", "verify", "verifique", "login", "entrar", "anti_fraud", "antibot", "blocked", "acesso negado", "unusual traffic", "tráfego incomum")
PRECO = re.compile(r"R\$\s*\d[\d\.]*,\d{2}")
resultados = []


def anota(nome, dados):
    resultados.append({"alvo": nome, **dados})
    print(f"::notice title={nome}::{json.dumps(dados, ensure_ascii=False)}", flush=True)


def http(nome, url):
    try:
        r = requests.get(url, headers={"User-Agent": UA, "Accept-Language": "pt-BR,pt;q=0.9"}, timeout=20)
        t = r.text.lower()
        anota(nome + "__http", {"status": r.status_code, "bytes": len(r.text),
                                 "precos": len(PRECO.findall(r.text)),
                                 "sinais": [s for s in SINAIS if s in t][:6], "url_final": r.url[:120]})
    except Exception as e:
        anota(nome + "__http", {"erro": str(e)[:150]})


async def navegador():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage",
                                                               "--disable-blink-features=AutomationControlled"])
        ctx = await browser.new_context(user_agent=UA, locale="pt-BR", viewport={"width": 1280, "height": 800})
        for nome, url in ALVOS:
            page = await ctx.new_page()
            apis = []

            async def on_resp(resp, apis=apis):
                if "shopee" in resp.url and ("search_items" in resp.url or "pdp/get" in resp.url):
                    apis.append(resp.status)

            page.on("response", lambda r: asyncio.create_task(on_resp(r)))
            t0 = time.time()
            try:
                resp = await page.goto(url, wait_until="domcontentloaded", timeout=25000)
                await asyncio.sleep(4)
                corpo = await page.inner_text("body")
                titulo = await page.title()
                tl = (corpo[:6000] + " " + titulo + " " + page.url).lower()
                anota(nome + "__chromium", {
                    "status": resp.status if resp else None, "titulo": titulo[:80], "url_final": page.url[:120],
                    "texto_bytes": len(corpo), "precos": len(PRECO.findall(corpo)),
                    "exemplos": PRECO.findall(corpo)[:3], "sinais": [s for s in SINAIS if s in tl][:6],
                    "api_shopee": apis[:5], "seg": round(time.time() - t0, 1)})
            except Exception as e:
                anota(nome + "__chromium", {"erro": str(e)[:150], "seg": round(time.time() - t0, 1)})
            await page.close()
            await asyncio.sleep(2)
        await browser.close()


for nome, url in ALVOS:
    http(nome, url)
asyncio.run(navegador())

ok = sum(1 for r in resultados if r["alvo"].endswith("__chromium") and r.get("precos", 0) > 0 and not r.get("sinais"))
print(f"RESUMO: {ok} de {len(ALVOS)} buscas no Chromium retornaram preços sem sinal de bloqueio")
if os.environ.get("GITHUB_STEP_SUMMARY"):
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
        f.write("```json\n" + json.dumps(resultados, ensure_ascii=False, indent=1) + "\n```\n")
