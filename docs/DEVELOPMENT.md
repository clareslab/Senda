# Guia de desenvolvimento

## 1. Estratégia

Implementar uma fase por vez. Não gerar o produto inteiro em uma única solicitação ao agente.

Toda tarefa deve terminar com:
- resumo do que foi implementado;
- arquivos alterados;
- comandos executados;
- testes e resultados;
- limitações conhecidas;
- próximo passo recomendado.

## 2. Fases

### Fase 1 — Fundação
- Repositório.
- React + TypeScript + Vite.
- Tailwind.
- Cloudflare Worker.
- D1 local e remoto.
- Bot Telegram.
- Validação de `initData`.
- Deploy inicial.

Status: implementada localmente (frontend, Worker, D1 local, migration `users`,
autenticação Telegram, `/api/v1/me`, webhook `/start`). Deploy remoto e registro
do webhook dependem de configuração externa — ver seção 9.

Critério: Mini App abre no Telegram e o backend identifica o usuário validado. Testar dois usuários e provar isolamento.

### Fase 2 — Interface
- Design system.
- Navegação.
- Tela Hoje.
- Calendário horizontal.
- Layout responsivo.

### Fase 3 — Hábitos
- CRUD.
- Biblioteca.
- Categorias.
- Frequências.
- Arquivamento.

### Fase 4 — Registros
- Estados.
- Logs.
- Calendário.
- Edição retroativa.
- Encerramento diário.

### Fase 5 — Notificações
- Preferências.
- Cron.
- Telegram Bot API.
- Idempotência e histórico.

### Fase 6 — Gamificação
- Ledger.
- Pontos.
- Níveis.
- Sequências.
- Conquistas.

### Fase 7 — Metas e analytics
- Metas.
- Indicadores.
- Gráficos.

### Fase 8 — Homologação
- Testes completos.
- Segurança.
- Staging.
- Produção.

## 3. Práticas obrigatórias

- TypeScript estrito.
- Validar entradas no servidor.
- Não duplicar regras de negócio no frontend.
- Não confiar no cliente para pontos ou identidade.
- Criar migrations SQL.
- Criar testes para regras de frequência, datas, pontuação e isolamento.
- Usar `.env.example` sem segredos.
- Incluir `.env`, tokens e credenciais no `.gitignore`.
- Fazer commits pequenos e descritivos.
- Não adicionar dependências sem necessidade.

## 4. Checklist de conclusão por tarefa

- [ ] Requisitos atendidos.
- [ ] Implementação funcional.
- [ ] Tipos e validações.
- [ ] Testes executados.
- [ ] Sem segredos no repositório.
- [ ] Documentação atualizada.
- [ ] Build aprovado.
- [ ] Commit realizado pelo responsável.

## 5. Comandos

Comandos confirmados com Wrangler `4.173.1`, Vite `8.4.2`, Vitest `5.1.2` e Node `24`.

```bash
npm install                 # instala dependências
npm run dev                 # frontend Vite em http://localhost:5173
npm run dev:worker          # build do frontend + wrangler dev em http://localhost:8787
npm run db:migrate:local    # aplica migrations no D1 local
npm run db:migrate:remote   # aplica migrations no D1 remoto (exige login na Cloudflare)
npm test                    # testes unitários e de integração (runtime do Worker)
npm run typecheck           # TypeScript estrito (app, worker e ferramentas)
npm run build               # build de produção do frontend em dist/
npm run deploy              # build + wrangler deploy
```

## 6. Execução local (Fase 1)

Pré-requisitos: Node.js 22+ e npm. Conta na Cloudflare apenas é necessária para
recursos remotos.

1. Instalar dependências:

```bash
npm install
```

2. Configurar os segredos locais (arquivo `.dev.vars`, ignorado pelo Git):

```
TELEGRAM_BOT_TOKEN=<token do BotFather>
TELEGRAM_WEBHOOK_SECRET=<segredo aleatório>
```

O template está em `.dev.vars.example`. Os demais valores públicos ficam em
`wrangler.toml` (`[vars]`) e podem ser ajustados por ambiente.

3. Aplicar a migration inicial no D1 local:

```bash
npm run db:migrate:local
```

4. Subir o backend:

```bash
npm run dev:worker
```

5. Conferir a saúde da API:

```bash
curl http://localhost:8787/api/v1/health
```

Resposta esperada:

```json
{ "success": true, "data": { "status": "healthy" }, "error": null }
```

6. Subir o frontend (em outro terminal):

```bash
npm run dev
```

O Vite encaminha `/api` para o Wrangler (`http://127.0.0.1:8787`), portanto
`VITE_API_BASE_URL` pode permanecer `/api/v1`.

### 6.1 Autenticação local

O `initData` só existe dentro do Telegram. Para validar o fluxo completo localmente:

1. publique o Mini App em uma URL HTTPS (por exemplo, `wrangler dev --remote` ou
   `cloudflared tunnel --url http://localhost:8787`);
2. configure `APP_BASE_URL` e `CORS_ALLOWED_ORIGINS` com essa URL;
3. abra o Mini App pelo botão do bot.

Os testes automatizados cobrem o mesmo caminho sem Telegram, usando vetores de
`initData` assinados com um token fictício (`tests/helpers/telegram.ts`).

## 7. Deploy de desenvolvimento

```bash
npx wrangler login
npx wrangler d1 create habit-app-dev   # copiar o database_id gerado para wrangler.toml
npm run db:migrate:remote
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npm run deploy
```

Cada ambiente (dev, staging, produção) deve ter D1 próprio, bot/token próprio e
URLs próprias. Não reutilizar o banco local no remoto.

## 8. Bot do Telegram (Fase 1)

O bot é atendido pelo próprio Worker em `POST /api/v1/telegram/webhook`. A rota
exige o cabeçalho `X-Telegram-Bot-Api-Secret-Token` igual a
`TELEGRAM_WEBHOOK_SECRET`; qualquer outro segredo é rejeitado com `401`.

Após o deploy, registre o webhook (usando o mesmo segredo):

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d "{\"url\":\"https://<worker-host>/api/v1/telegram/webhook\",\"secret_token\":\"<TELEGRAM_WEBHOOK_SECRET>\",\"allowed_updates\":[\"message\"]}"
```

O comando `/start` responde com uma mensagem de boas-vindas e um botão
`web_app` apontando para `APP_BASE_URL`. O botão só abre corretamente quando
`APP_BASE_URL` é uma URL HTTPS pública.

## 9. Pendências externas da Fase 1

- `database_id` do D1 remoto (gerado por `wrangler d1 create`).
- Domínio/URL pública do Mini App (`APP_BASE_URL`) — obrigatória para o Telegram.
- `TELEGRAM_BOT_USERNAME` real e registro do webhook.
- Rodapé do repositório GitHub e primeiro commit (decisão do responsável).
- Revogação do token exposto anteriormente em `Telegram.txt` (recomendado).

## 10. Política de mudanças

Se houver conflito entre uma decisão de implementação e o PRD:
1. Parar a implementação afetada.
2. Explicar o conflito.
3. Apresentar a opção tecnicamente correta.
4. Registrar a decisão antes de alterar o documento.
