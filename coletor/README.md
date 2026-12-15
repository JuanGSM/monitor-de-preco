# Coletor de preços

Lê o catálogo de produtos do banco (tabela `produtos`, só os ativos), pesquisa o preço atual de cada um nas lojas e grava o resultado no banco (`execucoes` e `leituras`). O painel mostra o que foi gravado.

Em produção ele roda no **GitHub Actions, 4 vezes por dia** (06h17, 12h17, 18h17 e 22h17 de Brasília), definido em `.github/workflows/coletor.yml`. Nada roda no seu computador.

## Como a pesquisa funciona

1. **Fase 1, HTTP leve** (`http_fetch.py`): API pública do Mercado Livre e leitura de `__NEXT_DATA__`/JSON-LD das páginas, em 8 threads. A Amazon pula esta fase.
2. **Fase 2, Chromium** (`navegador.py`): o que a fase 1 não resolveu abre num Chromium comum, sem login nem perfil salvo, com 3 abas simultâneas, bloqueio de imagens/rastreadores e uma loja por vez por domínio. Se o Mercado Livre bloquear 2 vezes, ele é pulado no resto da rodada.
3. **Validação** (`validacao.py`): o preço precisa estar entre o mínimo e o máximo do produto, e o título precisa ter todas as palavras obrigatórias e nenhuma proibida. Nas buscas, o resultado que cumpre todas as palavras tem prioridade; se nenhum cumprir, vale o mais barato da mesma marca que não tenha termo proibido.
4. **Quarentena** (`db.py`): se o preço caiu 35% ou mais, ou subiu 120% ou mais, em relação à última leitura válida, a leitura é gravada como `QUARENTENA` e não entra nas listas do painel.

Cada coleta grava uma linha em `execucoes` e uma por produto em `leituras`, tudo numa única transação. Itens que não puderam ser lidos ficam como `FALHA` ou `INDISPONIVEL`; isso não derruba a execução.

## Rodar

A partir da **raiz do repositório**:

```bash
pip install -r coletor/requirements.txt
python -m playwright install chromium

export DATABASE_URL="postgresql://usuario:senha@host/neondb?sslmode=require"   # ou um arquivo .env
python -m coletor --testar-db                       # confere a conexão
python -m coletor --dry-run --limite 5              # lê 5 produtos e mostra o resumo, sem gravar
python -m coletor --categoria "Areia" --loja Amazon # filtros por trecho do nome
python -m coletor                                   # coleta tudo e grava
```

| Opção | O que faz |
| --- | --- |
| `--categoria`, `--loja` | filtra por trecho do nome |
| `--limite N` | só os N primeiros produtos |
| `--workers N` | abas simultâneas do Chromium (padrão 3, máximo 6) |
| `--origem AGENDADA\|MANUAL` | origem registrada na execução |
| `--dry-run` | coleta, mostra o resumo e não grava |
| `--testar-db` | só testa a conexão e mostra as contagens |

O resumo de cada rodada também fica em `coletor/logs/resumo_*.json` (ignorado pelo Git; no Actions vira um artefato por 3 dias).

**Código de saída:** 0 mesmo que algumas lojas falhem; 2 só para erro de configuração ou de banco (por exemplo `DATABASE_URL` ausente), para o job ficar vermelho.

## Configuração

Só uma variável: `DATABASE_URL` (a connection string do Neon). No GitHub: **Settings > Secrets and variables > Actions > New repository secret**, nome `DATABASE_URL`. Localmente, uma variável de ambiente ou um `.env` em `coletor/` ou na raiz (nunca versionado).

O catálogo, as metas de preço e os cupons são editados no painel. O coletor não tem lista de produtos própria.

## Testes

```bash
pip install -r coletor/requirements-dev.txt
python -m pytest coletor/tests -q
```

Os testes de função e de HTTP não usam rede. O teste de banco (`test_db.py`) usa um Postgres com `db/schema.sql` aplicado, indicado em `TEST_DATABASE_URL`, e é ignorado se não houver banco. Ele cria e apaga os próprios dados.

## Limites conhecidos

- **Amazon:** funcionou a partir do GitHub Actions no teste de viabilidade (3 buscas, uma rodada). Pode pedir captcha com repetição, e isso só aparece com o uso ao longo dos dias.
- **Shopee:** removida. Ela bloqueia o IP do datacenter do GitHub e não há leitura legítima e gratuita.
- **Mercado Livre, drogarias e pet shops:** a lógica vem do coletor antigo, mas **não foi testada a partir do Actions**. Veja o resumo da primeira rodada (`por_loja`) para saber quais lojas leem de verdade.
- **Preço por CEP/assinatura:** sem login nem CEP salvo, o preço lido é o público, que pode diferir do preço com frete ou assinatura.
- **Agendamento do GitHub:** pode atrasar em horários de pico. O último passo do workflow reativa o agendamento, porque repositórios públicos têm o cron desligado após 60 dias sem atividade.
