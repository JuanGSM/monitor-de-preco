# Monitor de Preços

Painel pessoal para acompanhar preços e ver o que vale comprar agora. Tudo roda online, sem nada no seu computador.

- **Hoje:** duas listas separadas, **Comprar agora** (preços baixos) e **Preços altos, evitar**.
- **Produtos:** cadastro de produtos, metas de compra e tetos de preço, com histórico em gráfico.
- **Cesta:** escolhe em que loja comprar cada categoria para pagar o menor total, já com cupom e frete.
- **Configurações:** cupons, regras de frete e importação do catálogo antigo.

## Como funciona

```
GitHub Actions (4x por dia)      Neon (Postgres)        Vercel (Next.js)
coletor Python + Chromium  ───▶  catálogo e leituras ◀──  painel, protegido por senha
```

| Pasta | O que tem |
| --- | --- |
| `app/`, `components/`, `lib/` | Painel Next.js 16 (React 19, Tailwind 4), consultas SQL diretas ao Neon |
| `db/schema.sql` | Tabelas e views do banco |
| `coletor/` | Coletor Python (HTTP primeiro, Chromium quando precisa), lê o catálogo do banco e grava as leituras |
| `.github/workflows/` | Agenda do coletor no GitHub Actions |
| `proxy.ts` | Barreira de acesso: sem sessão válida, tudo vai para `/login` |

## Publicar (uma vez)

1. **Neon:** crie um projeto em [console.neon.tech](https://console.neon.tech). Em **Connect**, copie a connection string **pooled**.
2. **Banco:** no **SQL Editor** do Neon, cole o conteúdo de `db/schema.sql` e rode. (Ou, com o `.env.local` preenchido, `npm run db:migrate`.) Pode rodar de novo sem perder dados.
3. **Vercel:** em [vercel.com/new](https://vercel.com/new), importe este repositório (o Next.js é detectado sozinho) e defina as variáveis de ambiente:

   | Variável | Valor |
   | --- | --- |
   | `DATABASE_URL` | a connection string do Neon |
   | `APP_PASSWORD` | a senha que você vai digitar para entrar |
   | `AUTH_SECRET` | um valor aleatório, por exemplo `openssl rand -base64 32` |

4. **GitHub Actions:** em **Settings → Secrets and variables → Actions**, crie o segredo `DATABASE_URL` com a mesma connection string.
5. **Primeiro acesso:** abra o site, entre com a senha e vá em **Configurações → Importar catálogo** para enviar o `produtos_config.json` do coletor antigo (a Shopee é ignorada). Depois rode **Actions → Coletor de preços → Run workflow** para a primeira coleta.

## Desenvolvimento local

```bash
cp .env.example .env.local   # preencha DATABASE_URL, APP_PASSWORD e AUTH_SECRET
npm install
npm run db:migrate
npm run dev                  # http://localhost:3000
```

Outros comandos: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

## Limites e cuidados

- **Vercel Hobby** é para uso pessoal e não comercial. O painel só lê e edita o banco; a coleta não roda na Vercel.
- **Neon Free:** 1 GB por projeto e o banco "dorme" depois de 5 minutos sem uso, então o primeiro acesso após um tempo parado pode demorar alguns segundos.
- **GitHub Actions** é grátis em repositório público. O GitHub desliga agendamentos de repositórios públicos sem atividade por 60 dias; veja o workflow do coletor para a proteção contra isso.
- **Lojas** podem bloquear IPs de datacenter. Um produto sem leitura aparece em "Sem leitura ainda" no painel, nunca com preço inventado.
- O repositório é público: nunca versione `.env*`, cookies ou sessões de navegador. O `.gitignore` já cobre isso.
