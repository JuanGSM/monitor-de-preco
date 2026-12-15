from decimal import Decimal

import pytest

from coletor.modelos import OfferResult, interleave_by_store
from coletor.validacao import (
    brl_to_decimal,
    eh_variacao_anomala,
    extract_scoped_price_regex,
    is_search_url,
    normalize_match_text,
    validate_price_bounds,
    validate_title_variant,
    variacao_pct,
)


@pytest.mark.parametrize(
    "bruto,esperado",
    [
        ("R$ 1.234,56", Decimal("1234.56")),
        ("33,48", Decimal("33.48")),
        ("1.599", Decimal("1599.00")),
        (19.9, Decimal("19.90")),
        ("abc", None),
        (None, None),
        (0, None),
    ],
)
def test_brl_to_decimal(bruto, esperado):
    assert brl_to_decimal(bruto) == esperado


def test_limites_de_preco():
    assert validate_price_bounds(Decimal("30"), Decimal("16"), Decimal("55")) == (True, "")
    ok, motivo = validate_price_bounds(Decimal("10"), Decimal("16"), Decimal("55"))
    assert not ok and motivo.startswith("abaixo_do_minimo")
    ok, motivo = validate_price_bounds(Decimal("80"), Decimal("16"), Decimal("55"))
    assert not ok and motivo.startswith("acima_do_maximo")
    assert validate_price_bounds(Decimal("500"), Decimal("16"), None)[0]
    assert validate_price_bounds(None, Decimal("1"), None) == (False, "preco_invalido")


def test_titulo_com_termos_obrigatorios_e_proibidos():
    obrig, proib = ["clear", "400"], ["200ml", "condicionador"]
    assert validate_title_variant("Shampoo Anticaspa Clear Men 400ml", obrig, proib)[0]
    assert validate_title_variant("Shampoo Clear 200ml", obrig, proib) == (False, "termo_proibido:200ml")
    assert validate_title_variant("Shampoo Dove 400ml", obrig, proib) == (False, "falta_termo:clear")
    # acentos e vírgula decimal são normalizados
    assert normalize_match_text("Ração 10,1kg") == "racao 10.1kg"


def test_preco_no_texto_ignora_parcelas_e_frete():
    texto = "Shampoo Clear\n10x de R$ 3,50\nFrete R$ 15,00\nR$ 31,99\nR$ 27,00 /kg"
    preco, _ = extract_scoped_price_regex(texto, Decimal("16"), Decimal("55"))
    assert preco == Decimal("31.99")


def test_url_de_busca():
    assert is_search_url("https://lista.mercadolivre.com.br/shampoo-clear")
    assert is_search_url("https://www.amazon.com.br/s?k=fio+dental")
    assert not is_search_url("https://www.amazon.com.br/dp/B000000000")


def test_preco_por_unidade():
    r = OfferResult(1, "Cat", "M", "P", "Amazon Brasil", "https://x", qtd_unidades=3)
    assert r.preco_por_unidade is None  # ainda sem leitura válida
    r.preco, r.status_validacao = Decimal("30.00"), "OK"
    assert r.preco_por_unidade == Decimal("10.00")
    r.status_validacao = "QUARENTENA"
    assert r.preco_por_unidade is None


def test_limites_da_quarentena():
    ant = Decimal("100")
    assert eh_variacao_anomala(Decimal("65"), ant) == (True, Decimal("-35.00"))   # exatamente -35%
    assert eh_variacao_anomala(Decimal("66"), ant)[0] is False
    assert eh_variacao_anomala(Decimal("220"), ant) == (True, Decimal("120.00"))  # exatamente +120%
    assert eh_variacao_anomala(Decimal("219"), ant)[0] is False
    assert eh_variacao_anomala(Decimal("40"), None) == (False, None)              # primeira leitura
    assert variacao_pct(Decimal("90"), Decimal("100")) == Decimal("-10.00")


def test_intercalar_lojas():
    def item(i, loja):
        return OfferResult(i, "C", "", f"p{i}", loja, f"https://x/{i}")

    fila = [item(1, "A"), item(2, "A"), item(3, "A"), item(4, "B"), item(5, "C")]
    assert [x.loja for x in interleave_by_store(fila)] == ["A", "B", "C", "A", "A"]
