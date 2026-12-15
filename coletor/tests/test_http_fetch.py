"""Fase 1 sem rede: respostas simuladas da API do Mercado Livre e de uma página com JSON-LD."""
from decimal import Decimal

from coletor.http_fetch import extract_jsonld_price, fetch_http_fast
from coletor.modelos import OfferResult


class RespostaFalsa:
    def __init__(self, status=200, json_data=None, text=""):
        self.status_code, self._json, self.text = status, json_data, text

    def json(self):
        return self._json


class SessaoFalsa:
    def __init__(self, resposta):
        self.resposta, self.urls = resposta, []

    def get(self, url, timeout=None):
        self.urls.append(url)
        return self.resposta


def _item(link, **kw):
    base = dict(produto_id=1, categoria="Shampoo", marca="Clear", produto="Shampoo Clear 400ml", loja="Mercado Livre",
                link=link, preco_min_valido=Decimal("16"), preco_max_valido=Decimal("55"),
                palavras_obrigatorias=["clear", "400"], palavras_proibidas=["200ml"])
    base.update(kw)
    return OfferResult(**base)


def test_busca_ml_escolhe_o_mais_barato_que_passa_na_validacao():
    resultados = [
        {"title": "Shampoo Clear 200ml", "price": 12.0, "available_quantity": 5, "permalink": "https://ml/a"},   # proibido
        {"title": "Shampoo Clear Men 400ml", "price": 29.9, "available_quantity": 3, "permalink": "https://ml/b"},
        {"title": "Shampoo Clear Men 400ml", "price": 24.5, "available_quantity": 0, "permalink": "https://ml/c"},  # sem estoque
        {"title": "Shampoo Clear Men 400ml Kit", "price": 99.0, "available_quantity": 1, "permalink": "https://ml/d"},  # acima do máximo
    ]
    sessao = SessaoFalsa(RespostaFalsa(json_data={"results": resultados}))
    item = _item("https://lista.mercadolivre.com.br/shampoo-clear-men-400ml")
    preco, metodo, disponivel = fetch_http_fast(sessao, item)
    assert (preco, metodo, disponivel) == (Decimal("29.90"), "api_ml_busca", True)
    assert item.link_encontrado == "https://ml/b"


def test_amazon_nao_usa_http():
    sessao = SessaoFalsa(RespostaFalsa(text="x" * 5000))
    preco, metodo, _ = fetch_http_fast(sessao, _item("https://www.amazon.com.br/s?k=shampoo", loja="Amazon Brasil"))
    assert preco is None and metodo == "falha" and sessao.urls == []


def test_jsonld_com_preco_e_disponibilidade():
    html = ('<script type="application/ld+json">{"@type":"Product","name":"X",'
            '"offers":{"price":"39.90","availability":"https://schema.org/InStock"}}</script>')
    assert extract_jsonld_price(html) == (Decimal("39.90"), True)
    esgotado = html.replace("InStock", "OutOfStock")
    assert extract_jsonld_price(esgotado) == (Decimal("39.90"), False)
