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
- Cloudflare Worker + Hono.
- D1 local e remoto.
- Bot Telegram.
- Troca de `initData` por sessão própria.
- Webhook privado e idempotente.
- Validação de ambiente e deploy.
- Deploy inicial.

Status: implementada localmente e revisada com hardening de segurança. O
deploy remoto permanece bloqueado até a substituição dos placeholders em
`wrangler.toml` e a instalação dos secrets no ambiente escolhido.

### Fase 2 — Interface
- Design system.
- Navegação.
- Tela Hoje.
- Calendário horizontal.
- Layout responsivo.

Status: implementada. O design system usa tokens semânticos mapeados nas
variáveis `--tg-theme-*` do Telegram (com modo escuro), a navegação inferior
oferece Hoje, Calendário, Evolução e Perfil, e a tela Hoje mostra a faixa de
sete dias (3 anteriores, hoje, 3 posteriores), o progresso do dia e o estado
vazio sem hábitos. O onboarding inicial é gravado por `PATCH /api/v1/me`.
Calendário mensal, lista de hábitos e gráficos continuam como roadmap das
fases seguintes.

### Fase 3 — Hábitos
- CRUD.
- Biblioteca.
- Categorias.
- Frequências.
- Arquivamento.

Status: implementada. A migration `0005_create_habits.sql` cria `categories`,
`habits`, `habit_schedule`, `habit_frequency_history` e `habit_library` com
seed de categorias e sugestões. A API implementa `GET/POST /api/v1/habits`,
`GET/PATCH/DELETE /api/v1/habits/:id`, `GET /api/v1/categories` e
`GET /api/v1/habit-library`, sempre filtrando pela sessão do usuário. Mudança de
frequência vale a partir de uma data de vigência e arquivar preserva o histórico.
No app, o onboarding oferece a seleção de hábitos da biblioteca e a tela Hoje
permite criar, editar e arquivar hábitos.

### Fase 4 — Registros
- Estados.
- Logs.
- Calendário.
- Edição retroativa.
- Encerramento diário.

Status: implementada. A migration `0006_create_habit_logs.sql` cria
`habit_logs` com unicidade por `(habit_id, log_date)`. A API implementa
`PUT/DELETE /api/v1/habits/:id/logs/:date`, `GET /api/v1/logs`,
`GET /api/v1/daily-summary` e `GET /api/v1/calendar`. Os estados diários são
derivados do registro, da programação vigente e do encerramento do dia local
(`PENDING`, `DONE`, `NOT_DONE`, `UNRECORDED_CLOSED` e `NOT_APPLICABLE`), sem
gravar linhas artificiais para pendências. Registros aceitam apenas hoje e os
seis dias anteriores. No app, a tela Hoje permite marcar e corrigir realizeções
e a tela Calendário mostra o progresso do mês.

### Fase 5 — Notificações
- Preferências.
- Cron.
- Telegram Bot API.
- Idempotência e histórico.

Status: implementada. A migration `0007_create_notification_settings.sql` cria
`notification_settings` e `notification_history`, e a migration
`0010_restrict_notification_times.sql` restringe os horários ao conjunto
padronizado `08:00`, `14:00`, `20:00` e `22:00` (triggers de validação,
normalização dos registros existentes e índices por horário). A API implementa
`GET/PUT /api/v1/notifications/settings` com validação do conjunto de horários
e bloqueio de horários iguais quando as duas notificações estão ativas. O
Worker processa os envios em um Cron restrito aos slots
(`0,5,10,15,20,25 0,1,10,11,16,17,22,23 * * *` em UTC), no fuso
`America/Sao_Paulo`: fora das janelas a rotina encerra sem consultar o banco e,
dentro delas, apenas os usuários do horário atual são selecionados. O envio é
reivindicado idempotentemente por usuário, tipo e data, e a secundária é
descartada quando não há hábitos pendentes. No app, as preferências ficam na
tela Perfil, com seleção entre os quatro horários.

### Fase 6 — Gamificação
- Ledger.
- Pontos.
- Níveis.
- Sequências.
- Conquistas.

Status: implementada. A migration `0008_create_gamification.sql` cria
`points_history`, `achievements` e `user_achievements`. Os pontos são
concedidos pelo backend no registro diário: `+10` por hábito realizado, `+20`
por dia completo, `+50` a cada nova sequência de 7 dias e `+200` a cada nova
sequência de 30 dias. Cada evento usa uma chave de idempotência por usuário,
então registros repetidos não duplicam pontos e correções não removem pontos já
concedidos. A API expõe `GET /api/v1/gamification/summary`,
`GET /api/v1/gamification/history` e `GET /api/v1/achievements`. No app, a aba
Evolução mostra nível, pontos, sequência atual, recorde, conquistas e o
histórico recente.

### Fase 7 — Metas e analytics
- Metas.
- Indicadores.
- Gráficos.

Status: implementada. A migration `0009_create_goals.sql` cria `goals`, com
metas individuais (`HABIT`), semanais (`WEEKLY`) e mensais (`MONTHLY`) e
indicadores de realizações, dias completos ou consistência. A API implementa
`GET/POST /api/v1/goals`, `PATCH /api/v1/goals/:id` e
`DELETE /api/v1/goals/:id` (encerra sem apagar o histórico) e os endpoints
`/api/v1/analytics/overview|daily|habits|categories|weekly|monthly`. No app, a
aba Evolução mostra nível, pontos, sequências, indicadores por período, cinco
gráficos (evolução diária, consistência semanal, desempenho por hábito e por
categoria e evolução da pontuação) e a gestão de metas.

### Fase 8 — Homologação
- Testes completos.
- Segurança.
- Staging.
- Produção.

Status: homologação concluída em staging e produção. As suítes de segurança
(`tests/integration/security.test.ts`) e de isolamento entre usuários
(`tests/integration/multi-user.test.ts`) foram adicionadas, a recuperação de
notificações falhas foi implementada (reenvio em até 30 minutos do horário
configurado) e o relatório de homologação está em
[docs/HOMOLOGACAO.md](HOMOLOGACAO.md). A publicação em produção foi concluída
em 14/12/2026: `https://habit-app-production.fvclares.workers.dev`, com D1
próprio, migrations `0001` a `0010`, secrets instalados e webhook do bot
registrado.

## 3. Práticas obrigatórias

- TypeScript estrito.
- Validar entradas no servidor.
- Não duplicar regras de negócio no frontend.
- Não confiar no cliente para pontos ou identidade.
- Criar migrations SQL.
- Criar testes para cada regra corrigida ou crítica.
- Usar `.env.example` sem segredos.
- Incluir `.env`, tokens e credenciais no `.gitignore`.
- Fazer commits pequenos e descritivos.
- Não adicionar dependências sem necessidade.
- Não iniciar novas fases sem autorização.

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
npm test                    # testes Vitest e Node
npm run typecheck           # TypeScript estrito (app, worker e ferramentas)
npm run build               # build de produção do frontend em dist/
npm run lint                # ESLint
npm run verify              # lint + typecheck + scan de segredos + build + testes
npm run check:secrets       # scan do working tree e do histórico Git
npm run test:bundle         # garante que secrets do Worker não estão no bundle
npm run smoke:local         # smoke test do Worker local (exige dev:worker ativo)
```

`npm run verify` é o gate obrigatório executado antes de qualquer deploy.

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

O template está em `.dev.vars.example`. Os valores públicos de desenvolvimento
ficam na seção raiz `[vars]` de `wrangler.toml`.

3. Aplicar as migrations no D1 local:

```bash
npm run db:migrate:local
```

4. Subir o backend:

```bash
npm run dev:worker
```

5. Conferir liveness e readiness:

```bash
curl http://localhost:8787/api/v1/live
curl http://localhost:8787/api/v1/health
```

Respostas esperadas:

```json
{ "success": true, "data": { "status": "alive" }, "error": null }
{ "success": true, "data": { "status": "healthy" }, "error": null }
```

6. Subir o frontend (em outro terminal):

```bash
npm run dev
```

O Vite encaminha `/api` ao Wrangler (`http://127.0.0.1:8787`), portanto
`VITE_API_BASE_URL` pode permanecer `/api/v1`.

### 6.1 Autenticação local

O `initData` real só existe dentro do Telegram, mas o backend pode ser validado
localmente: o smoke test assina um `initData` de teste com o token do bot
definido em `.dev.vars` e exercita a troca por sessão, o uso do token e a
revogação.

1. Mantenha `npm run dev:worker` em execução;
2. em outro terminal, execute:

```bash
npm run smoke:local
```

O script verifica `GET /api/v1/live`, `GET /api/v1/health`, a criação da
sessão, o acesso a `GET /api/v1/me`, a revogação e a rejeição de requisição com
segredo de webhook inválido. Nenhum segredo é impresso e nenhuma mensagem é
enviada ao Telegram.

O smoke usa o usuário de teste `telegram_id 987654321`. Em D1 remoto, remova
esse usuário ao final do teste, apagando antes as tabelas que referenciam
`users(id)` sem `ON DELETE CASCADE`:

```bash
npx wrangler d1 execute habit-app-staging --remote --command \
  "DELETE FROM goals WHERE user_id IN (SELECT id FROM users WHERE telegram_id = '987654321');
   DELETE FROM points_history WHERE user_id IN (SELECT id FROM users WHERE telegram_id = '987654321');
   DELETE FROM user_achievements WHERE user_id IN (SELECT id FROM users WHERE telegram_id = '987654321');
   DELETE FROM habit_logs WHERE user_id IN (SELECT id FROM users WHERE telegram_id = '987654321');
   DELETE FROM users WHERE telegram_id = '987654321';"
```

Para validar a entrega dentro do app, publique o Mini App em uma URL HTTPS,
configure `APP_BASE_URL` e `CORS_ALLOWED_ORIGINS` com essa URL e abra o app
pelo botão do bot.

O frontend troca o `initData` por um token opaco de 30 minutos. O D1 recebe
somente o hash SHA-256 do token. O `initData` é rejeitado quando possui mais de
3600 segundos e não é persistido nem registrado.

Os testes automatizados cobrem o mesmo caminho sem Telegram, usando vetores de
`initData` assinados com um token fictício (`tests/helpers/telegram.ts`).

## 7. Ambientes e deploy remoto

Ambientes disponíveis em `wrangler.toml`: `development`, `staging` e
`production`. Cada ambiente possui D1, URL, username e secrets próprios.

Antes do primeiro deploy de um ambiente:

1. crie o D1 e copie o `database_id` real para a seção `[env.<ambiente>]`;
2. substitua `APP_BASE_URL`, `TELEGRAM_BOT_USERNAME` e
   `CORS_ALLOWED_ORIGINS` pelos valores reais;
3. valide a configuração:

```bash
npm run validate:deploy -- staging
npm run validate:deploy -- production
```

4. aplique as migrations no D1 remoto:

```bash
npm run db:migrate:remote -- staging
npm run db:migrate:remote -- production
```

5. instale os secrets:

```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN --env staging
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --env staging
```

6. publique:

```bash
npm run deploy:staging
npm run deploy:production
```

O script de deploy executa `npm run verify` antes do Wrangler. O preflight
recusa placeholders, URLs que não sejam HTTPS públicas, secrets em `[vars]`,
origens CORS inválidas e `database_id` ausente ou placeholder.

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

O webhook aceita somente mensagens privadas e processa `/start` ou
`/start@<username-do-próprio-bot>`. O comando responde com uma mensagem de
boas-vindas e um botão `web_app` apontando para `APP_BASE_URL`. O `update_id` é
deduplicado no D1 e falhas podem ser recuperadas sem repetir execuções
concorrentes.

## 9. Ambientes publicados

### Staging

- Worker: `habit-app-staging`
- URL: `https://habit-app-staging.fvclares.workers.dev`
- D1: `habit-app-staging` (`f5e792cd-0158-46a2-a92c-b0f63dba3864`)
- Migrations `0001` a `0010` aplicadas.
- Secrets `TELEGRAM_BOT_TOKEN` e `TELEGRAM_WEBHOOK_SECRET` instalados.
- Webhook registrado em `https://habit-app-staging.fvclares.workers.dev/api/v1/telegram/webhook`.
- Bot: `Verde21bot`, com botão do menu apontando para a URL do Mini App.

### Development

- Worker: `habit-app-development`
- URL: `https://habit-app-development.fvclares.workers.dev`
- D1: `habit-app-development` (`b0e3b867-64e6-450a-8891-12a97fb32cc1`, região WEUR)
- Migrations `0001` a `0010` aplicadas.
- Secrets próprios instalados (arquivo local `.dev.vars.development`).
- Webhook não registrado: o Telegram aceita um webhook por bot e o bot atual
  aponta para produção.

### Production

- Worker: `habit-app-production`
- URL: `https://habit-app-production.fvclares.workers.dev`
- Versão publicada: `524dfc83-e810-4b9c-bac1-12e5e6770ef2`
- D1: `habit-app-production` (`acc76318-52e8-46ff-b64d-d4bc2a3a487c`, região WEUR)
- Migrations `0001` a `0010` aplicadas.
- Secrets `TELEGRAM_BOT_TOKEN` e `TELEGRAM_WEBHOOK_SECRET` instalados (arquivo
  local `.dev.vars.production`).
- Webhook registrado em `https://habit-app-production.fvclares.workers.dev/api/v1/telegram/webhook`.
- Bot: `Verde21bot`, com botão do menu apontando para a URL de produção.

## 10. Pendências externas

- Bot e token exclusivos de produção (recomendado) e rotação do token atual no
  BotFather.
- Domínio próprio (além de `workers.dev`) para o Mini App em produção.
- Revogação e rotação de qualquer token do bot que tenha sido exposto.

## 11. Política de mudanças

Se houver conflito entre uma decisão de implementação e o PRD:
1. Parar a implementação afetada.
2. Explicar o conflito.
3. Apresentar a opção tecnicamente correta.
4. Registrar a decisão antes de alterar o documento.
