# Painel da Casa

Painel web leve, fundo preto, para o iPhone 7 Plus (Safari iOS 15) e qualquer
navegador. Sem framework e sem build: HTML/CSS/JS vanilla em `index.html`,
funções serverless da Vercel em `api/`, armazenamento em `lib/store.js`.

Mostra: relógio com segundos + data (America/Sao_Paulo), saldo do mês em
verde, já gasto, por dia, por dia não útil, VR Felipe e VR Karlinha,
próximos lembretes e manchetes de notícias. Atualiza a cada 60s.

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
No iPhone: abrir a URL, salvar na tela inicial, brilho baixo, Acesso Guiado.
