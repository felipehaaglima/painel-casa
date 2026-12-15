# Painel da Casa

Painel web leve, fundo preto, para o iPhone 7 Plus (Safari iOS 15) e qualquer
navegador. Sem framework e sem build: HTML/CSS/JS vanilla em `index.html`,
funções serverless da Vercel em `api/`, armazenamento em `lib/store.js`.

Mostra, em carrossel de telas cheias sem scroll (auto-rotação ~10s, toque
avança, swipe navega, pontinhos indicam a página): (1) relógio com segundos
+ data (America/Sao_Paulo), saldo do mês em verde e já gasto; (2) por dia,
por dia não útil, VR Felipe e VR Karlinha; (3) próximos lembretes;
(4) manchetes de notícias. Estado/notícias atualizam a cada 60s.
É um PWA (`manifest.json` + metas Apple): adicionado à tela inicial, abre
em tela cheia, sem barra de navegador.

## Acesso por aprovação de dispositivo

Um site na internet não enxerga o MAC address de quem acessa (o navegador não
expõe isso; o servidor só vê IP e user-agent). O efeito equivalente, mais
seguro e revogável:

1. O aparelho abre o painel, gera uma identidade + chave secreta no navegador
   (localStorage) e cria um pedido pendente, mostrando um código curto de
   6 caracteres. A tela faz polling e sai do "aguardando" sozinha.
2. Haag pergunta ao Muse: "tem algum aparelho pedindo aprovação?"
3. Muse lista os pendentes (`GET /api/admin`) e Haag decide sim ou não.
4. Muse aprova/nega (`POST /api/admin`). Revogar = `action: "revoke"`.

Só aparelhos aprovados recebem `GET /api/state` e `GET /api/news`.
Segredos de aparelho são guardados só como hash SHA-256; comparações de
token/hash são em tempo constante.

## Notícias

`GET /api/news` (só aparelho aprovado) busca manchetes de RSS público
brasileiro (G1; fallback Agência Brasil e UOL), cache de ~30 min no storage,
só título + fonte + hora. Se o feed falhar, devolve cache antigo ou lista
vazia — o painel nunca quebra por causa de notícia.
Variáveis opcionais: `NEWS_RSS_URL`, `NEWS_SOURCE`.

## Variáveis de ambiente (Vercel)

Nunca commitar valores. `.gitignore` cobre `.env*`.

| Variável | Para quê |
|---|---|
| `ADMIN_TOKEN` | Token que o Muse usa na API admin. Longo e aleatório. |
| `BLOB_STORE_ID` / `BLOB_READ_WRITE_TOKEN` | Vercel Blob privado conectado ao projeto (injetadas pela integração Storage). É o storage persistente usado em produção. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Alternativa: Vercel KV / Upstash. Ou `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`. |
| `NEWS_RSS_URL` / `NEWS_SOURCE` | Opcional: trocar o feed de notícias. |

Sem Blob nem KV, o armazenamento cai para memória do processo e **não
persiste** entre chamadas serverless — aparelhos aprovados e estado se perdem.

## API admin (Muse)

```http
GET  /api/admin            Authorization: Bearer <ADMIN_TOKEN>
POST /api/admin            { "deviceId": "...", "action": "approve" | "deny" | "revoke" }
PUT  /api/admin            { "state": { ... } }
```

Estado exibido (exemplo):

```json
{
  "monthLabel": "janeiro",
  "balance": 413.87,
  "spent": 1271.47,
  "perDay": 24.34,
  "perNonWorkingDay": 68.98,
  "vrFelipe": 4.38,
  "vrKarla": 45.38,
  "reminders": [
    { "when": "16/12", "text": "Entrega marmitas Paprikka" },
    { "when": "19/12 09:00", "text": "Exames Unimed Fortaleza" }
  ],
  "note": ""
}
```

A fonte da verdade continua sendo a Planilha de Gastos; este painel só exibe.
Quando o saldo mudar, o Muse faz um novo `PUT /api/admin` com o estado
completo (incluindo lembretes atualizados).

## Deploy

Projeto Vercel ligado a este repositório GitHub (framework: Other, sem build
command, root na raiz). Push na `main` gera deploy de produção.

Instalar no iPhone (sem barra de navegador): abrir a URL no **Safari**,
tocar em **Compartilhar > Adicionar à Tela de Início**, confirmar. O ícone
abre o painel em tela cheia. Brilho baixo + Acesso Guiado para deixar fixo.

A aprovação é **por navegador**: Safari/tela inicial gera um código novo
(diferente do Chrome já aprovado). Haag pede a aprovação no chat com Muse,
que aprova o código via API admin.
