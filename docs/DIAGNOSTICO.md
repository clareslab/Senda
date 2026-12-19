# Diagnóstico técnico completo — Habit App (Telegram Mini App)

Documento de transferência para análise externa (por exemplo, ChatGPT). Descreve
**o que foi construído**, **como a pasta está organizada**, **como a ferramenta
funciona por dentro**, **qual o estado operacional** e **quais são os riscos e
limitações conhecidas**.

- Repositório: `clareslab/Senda` (GitHub), branch `main`
- Caminho local: `C:\Users\ferna\OneDrive\Desktop\Verde21`
- Período de execução: 13/12/2026 a 14/12/2026
- Commits: 49 (de `59268e0` a `637c86a`)
- Última versão publicada em produção: `524dfc83-e810-4b9c-bac1-12e5e6770ef2`

> Documento factual. As seções 11 (riscos), 12 (pendências) e 13 (checklist de
> análise) são as partes pensadas para alimentar uma revisão crítica.

---

## 1. Resumo executivo

O Habit App é um aplicativo multiusuário de acompanhamento de hábitos
distribuído como Telegram Mini App. O usuário abre o app pelo botão do bot, o
frontend React troca o `initData` do Telegram por uma sessão própria de 30
minutos e toda a regra de negócio é resolvida no backend (Cloudflare Worker +
Hono + D1). O estado é derivado, não armazenado: não existe linha "pendente"
no banco — o que existe é registro do que foi feito/não feito e o resto é
calculado a partir da agenda do hábito e do fechamento do dia local.

O MVP completo (8 fases) está implementado, testado e publicado em três
ambientes (`development`, `staging`, `production`). O gate de qualidade é
`npm run verify` (lint + typecheck + scan de segredos + build + 293 testes
Vitest + 21 testes Node + scan do bundle) e ele roda automaticamente antes de
qualquer deploy.

| Dimensão | Estado |
|---|---|
| Escopo funcional (8 fases) | 100% implementado |
| Cobertura de teste | 314 testes (293 Vitest + 21 Node) em 37 arquivos |
| Ambientes publicados | 3 (development, staging, production) |
| Migrations D1 | 10 (`0001` a `0010`), aplicadas nos 3 ambientes |
| Rotas de API | 34 combinações método+rota (25 caminhos) + 17 handlers de método não permitido |
| Bundle do frontend | 757,89 kB minificado (215,56 kB gzip) em um único chunk |
| Segredos versionados | 0 (scan automático em working tree + histórico Git) |
| Bloqueios técnicos abertos | nenhum para a operação do MVP |

---

## 2. A ferramenta: o que o usuário faz

### 2.1 Fluxo de uso

1. O usuário conversa com o bot `Verde21bot` no Telegram e toca no botão do menu
   ("Abrir Habit App"), que abre o Mini App em produção.
2. O frontend chama `WebApp.ready()`/`expand()` e troca o `initData` por uma
   sessão: `POST /api/v1/auth/session` com o header `X-Telegram-Init-Data`.
3. Se `onboarding_completed = 0`, o app mostra o onboarding (2 etapas:
   introdução + seleção de hábitos da biblioteca com 15 sugestões em 8
   categorias).
4. Depois, o app abre na aba **Hoje** com 4 abas fixas: Hoje, Calendário,
   Evolução e Perfil. Não há roteamento por URL — a seção é estado local.

### 2.2 Abas e funcionalidades

| Aba | Funcionalidade | Endpoints consumidos |
|---|---|---|
| Hoje | Faixa rolável de 7 dias (3 anteriores, hoje, 3 posteriores), progresso do dia, lista de hábitos do dia com marcação de realizado/não realizado, criação/edição/arquivamento de hábito | `GET /daily-summary`, `GET /habits`, `PUT/DELETE /habits/:id/logs/:date`, `POST/PATCH/DELETE /habits/:id` |
| Calendário | Matriz mensal com estado por dia e resumo do período | `GET /calendar` |
| Evolução | Nível, pontos, sequência atual/recorde, conquistas, 6 indicadores, 5 gráficos, gestão de metas | `GET /gamification/summary`, `/history`, `/achievements`, `/analytics/*`, `GET/POST/PATCH/DELETE /goals` |
| Perfil | Identidade do Telegram, conclusão do onboarding, preferências de notificação (2 lembretes) | `GET/PATCH /me`, `GET/PUT /notifications/settings` |

### 2.3 Regras de domínio consolidadas

**Datas e tempo**

- Fuso fixo `America/Sao_Paulo` para toda a lógica de dias (`shared/lib/dates.ts:1`).
- Semana começa na segunda-feira; domingo é o último dia.
- Janela de edição retroativa: **hoje + 6 dias anteriores**. O mesmo limite vale
  para `start_date` de um hábito.
- Días futuros nunca contam como falha.
- O dia corrente é "aberto": enquanto não fechar, não vira falha nem gera
  sequência quebrada.

**Estados diários (derivados, não persistidos)**

`PENDING` → `DONE` | `NOT_DONE` | `UNRECORDED_CLOSED` | `NOT_APPLICABLE`.
`UNRECORDED_CLOSED` significa: o dia já fechou, o hábito estava previsto e não
existe registro — é falha por ausência, sem gravar linha artificial no banco.

**Frequências de hábito**: `DAILY`, `WEEKDAYS` (dias da semana) e
`WEEKLY_TARGET` (N vezes por semana). Troca de frequência vale a partir de uma
data de vigência e fica registrada em `habit_frequency_history`.

**Pontuação e níveis**

| Evento | Pontos |
|---|---|
| Hábito realizado | +10 |
| Dia completo | +20 |
| Novo múltiplo de 7 dias de sequência | +50 |
| Novo múltiplo de 30 dias de sequência | +200 |

Níveis: Iniciante (0), Consistente (300), Disciplinado (800), Determinado
(1500), Imparável (3000), Mestre dos Hábitos (5000).

**Metas**: `HABIT` (exige `habitId`), `WEEKLY`, `MONTHLY`; métricas
`COMPLETIONS`, `COMPLETE_DAYS`, `PERCENTAGE`; status `IN_PROGRESS`,
`COMPLETED`, `NOT_ACHIEVED`, `CLOSED`. Período máximo: 7 / 31 / 366 dias.
`goalType` é imutável após a criação; `DELETE` arquiva (`active = false`) sem
apagar histórico.

**Notificações**: quatro horários fixos (`08:00`, `14:00`, `20:00`, `22:00`)
com lembrete principal em `20:00` e secundário em `08:00` por padrão. O Cron
dispara apenas nas horas dos slots e, fora delas, a rotina encerra sem tocar o
banco. A secundária só é enviada se houver hábitos pendentes (caso contrário
fica `SKIPPED`).

---

## 3. Arquitetura

```
Telegram (Mini App)
   │  initData (HMAC do Telegram) + session token (Bearer, 30 min)
   ▼
Cloudflare Worker (Hono)  ──── Cron por slot ────►  rotina de notificações
   │  rotas / middleware / serviços / validações
   ▼
Cloudflare D1 (SQLite)  ◄── migrations versionadas (0001..0010)
```

Decisões estruturais:

- **Estado derivado**: o banco guarda apenas registro, configuração e ledger;
  qualquer "estado do dia" é calculado. Isso elimina o problema de linha
  pendente desatualizada e mantém o histórico auditável.
- **Ledger append-only**: `points_history` só recebe eventos, nunca remove.
  Correção de um registro não devolve pontos; a idempotência por
  `(user_id, idempotency_key)` impede duplicidade.
- **Regras puras fora do React**: `shared/lib/*` e `worker/validation/*` contêm
  a lógica testável; o frontend consome a API, não recalcula regra de negócio.
- **Frontend sem roteador**: abas em estado local, sem dependência extra.
- **Sem autenticação por e-mail/senha**: o Telegram é a fonte de identidade.

### 3.1 Autenticação (cadeia completa)

1. `POST /api/v1/auth/session` exige o header `X-Telegram-Init-Data`
   (ausente → `401 AUTH_REQUIRED`).
2. Validação do `initData` (`worker/telegram/auth.ts:24-59`):
   - limite de 4096 caracteres e `hash` hexadecimal de 64 caracteres;
   - `data-check-string` = todos os parâmetros exceto `hash`, ordenados por
     chave, separados por `\n`;
   - chave secreta = `HMAC-SHA256("WebAppData", botToken)`;
   - hash esperado = `HMAC-SHA256(chaveSecreta, dataCheckString)`;
   - comparação por SHA-256 das duas strings com XOR sem curto-circuito
     (`worker/lib/crypto.ts:7-17`).
3. Idade do `initData`: máximo 3600 s (`401 AUTH_EXPIRED`); data mais de 60 s
   no futuro → `401 INVALID_AUTH_DATA`.
4. O usuário é criado/atualizado por `telegram_id` (timezone
   `America/Sao_Paulo`).
5. O token de sessão são 32 bytes aleatórios em Base64URL sem padding
   (43 caracteres). Só o **SHA-256** do token é persistido em
   `auth_sessions.token_hash` (`worker/services/sessions.ts:28-88`).
6. TTL fixo de **1800 s (30 min)**, sem renovação.
7. `DELETE /api/v1/auth/session` revoga por hash (funciona mesmo com sessão já
   expirada).
8. Middleware (`worker/middleware/auth.ts:13-31`): header ausente →
   `401 AUTH_REQUIRED`; scheme/token malformados ou sessão inválida/expirada →
   `401 SESSION_INVALID`.

### 3.2 Webhook do Telegram

- Segredo validado por `X-Telegram-Bot-Api-Secret-Token`; ausente/divergente →
  `401 INVALID_WEBHOOK_SECRET`; bot sem token → `500 BOT_NOT_CONFIGURED`.
- Corpo limitado a 100.000 bytes (verificado no `Content-Length` e durante a
  leitura do stream) → `413 PAYLOAD_TOO_LARGE`.
- Schema validado: `update_id` inteiro seguro positivo; quando há `message`,
  `message_id`, `chat.id`, `chat.type`, `text` (≤4096) e `from.id` com tipos
  esperados.
- Deduplicação por `update_id` (chave primária em `telegram_updates`):
  `COMPLETED` → `200 {handled:true, duplicate:true}`; `PROCESSING` concorrente →
  `409 UPDATE_IN_PROGRESS`; `FAILED` ou `PROCESSING` há mais de 60 s podem ser
  reivindicados.
- Único comando atendido: `/start` (e `/start@<username>`), apenas em chat
  privado → responde com botão Web App apontando para `APP_BASE_URL`.
  Timeout de 5 s nas chamadas ao Telegram; erro → `502 TELEGRAM_API_ERROR`.

### 3.3 Rotina agendada e notificações

- Cron `0,5,10,15,20,25 0,1,10,11,16,17,22,23 * * *` na base, em staging e em
  produção (48 execuções/dia por ambiente, contra 288 do agendamento `*/5`).
  As horas UTC cobrem os quatro slots nos offsets `UTC-3` e `UTC-2`; o
  handler executa a rotina via `context.waitUntil` e absorve rejeições
  (`worker/index.ts:14-22`).
- Janela de disparo: do minuto-alvo até, exclusivo, +30 min; slot nominal de
  5 min (`shared/lib/notifications.ts`).
- **Saída antecipada**: a rotina calcula o slot ativo a partir do horário local
  (`getActiveNotificationSlot`); fora das janelas ela retorna sem executar
  nenhuma consulta ao D1.
- **Consulta filtrada**: dentro da janela, `listNotificationTargets(db, slot)`
  seleciona apenas usuários cujo `primary_time` ou `secondary_time` é o slot
  atual (índices `idx_notification_settings_primary_time` e
  `idx_notification_settings_secondary_time`), em vez de varrer a tabela
  inteira a cada execução.
- Idempotência: `UNIQUE(user_id, notification_type, notification_date)` em
  `notification_history`. Estados: `PENDING` → `SENT` / `FAILED` / `SKIPPED`.
- Recuperação (correção da Fase 8): quando o registro único já existe, o código
  executa `UPDATE ... SET status='PENDING' WHERE ... AND status='FAILED'`.
  `SENT`, `SKIPPED` e `PENDING` **nunca** são reenviados; só `FAILED` é
  reivindicado, e apenas enquanto a janela de 30 min está aberta.
- A principal é enviada mesmo sem pendências; a secundária sem pendências vira
  `SKIPPED`.

### 3.4 Gamificação

- Sequência atual = dias completos consecutivos contados de trás para frente,
  ignorando dias neutros (sem hábito previsto). Recorde = maior sequência.
- Dia `COMPLETE` = tinha hábitos agendados e todos foram concluídos; sem
  agenda = `NEUTRAL`.
- Resumo calculado sobre janela de 365 dias; avaliação de marcos, 30 dias.
- Marcos de 7/30 dias reconhecidos quando a sequência é múltiplo exato — ou
  seja, `STREAK_7` também é concedido nas sequências 14, 21 e 28.
- Chaves de idempotência: `habit_done:<habitId>:<data>`,
  `day_complete:<data>`, `streak_7:<data>`, `streak_30:<data>`.
- Catálogo de conquistas: `first_habit_done`, `first_complete_day`,
  `first_week_complete` (não existe conquista de 30 dias no catálogo atual).

### 3.5 Segurança transversal

- CORS por lista exata de origens; `Origin` fora da lista → `403 FORBIDDEN_ORIGIN`
  (checagem antes de qualquer rota, inclusive públicas).
- Headers em toda resposta: `X-Request-Id` (UUID), `X-Content-Type-Options:
  nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
  `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
- HSTS (`max-age=31536000; includeSubDomains`) aplicado quando `APP_ENV !==
  "development"`.
- `public/_headers` reforça CSP/HSTS/Permissions-Policy nos assets estáticos.
- Erros usam envelope `{ success, data, error }` com códigos estáveis
  (`VALIDATION_ERROR`, `AUTH_REQUIRED`, `SESSION_INVALID`, `FORBIDDEN_ORIGIN`,
  `METHOD_NOT_ALLOWED`, `NOT_FOUND`, `PAYLOAD_TOO_LARGE`, `INVALID_WEBHOOK_SECRET`,
  `TELEGRAM_API_ERROR`, `INTERNAL_ERROR`, entre outros).
- Segredos nunca entram no `[vars]`; o preflight recusa se aparecerem lá.

---

## 4. API REST (34 combinações método+rota em 25 caminhos)

Rotas montadas em `worker/app.ts`. Todas sob o prefixo `/api/v1`.

### 4.1 Públicas

| Método | Rota | Observação |
|---|---|---|
| GET | `/live` | Liveness, sem dependência externa |
| GET | `/health` | Readiness |
| POST | `/auth/session` | Exige `X-Telegram-Init-Data` |
| POST | `/telegram/webhook` | Exige `X-Telegram-Bot-Api-Secret-Token` |

### 4.2 Autenticadas (Bearer)

| Método | Rota | Fase |
|---|---|---|
| DELETE | `/auth/session` | 1 |
| GET / PATCH | `/me` | 1 / 2 |
| GET | `/categories` | 3 |
| GET | `/habit-library` | 3 |
| GET / POST | `/habits` | 3 |
| GET / PATCH / DELETE | `/habits/:habitId` | 3 (DELETE = arquivar) |
| GET | `/logs` | 4 |
| GET | `/daily-summary` | 4 |
| GET | `/calendar` | 4 |
| PUT / DELETE | `/habits/:habitId/logs/:date` | 4 |
| GET / PUT | `/notifications/settings` | 5 |
| GET | `/gamification/summary` | 6 |
| GET | `/gamification/history` | 6 (paginado por cursor `id`) |
| GET | `/achievements` | 6 |
| GET / POST | `/goals` | 7 (POST → 201) |
| PATCH / DELETE | `/goals/:goalId` | 7 (DELETE = arquivar) |
| GET | `/analytics/overview` | 7 |
| GET | `/analytics/daily` | 7 |
| GET | `/analytics/habits` | 7 |
| GET | `/analytics/categories` | 7 |
| GET | `/analytics/weekly` | 7 |
| GET | `/analytics/monthly` | 7 |

Além disso, 17 handlers respondem `405 METHOD_NOT_ALLOWED` para métodos não
suportados em rotas já existentes.

### 4.3 Contrato

Envelope único:

```json
{ "success": true, "data": { }, "error": null }
{ "success": false, "data": null, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

Detalhamento completo em `docs/API.md` (527 linhas).

---

## 5. Banco de dados (D1 / SQLite)

9 migrations versionadas em `database/migrations/`. Resultado: **15 tabelas**,
**15 índices**, **4 triggers** e 1 tabela temporária de guarda (descartada
pela própria migration `0004`). Convenções: IDs `INTEGER PRIMARY KEY`, datas como `TEXT` ISO
`YYYY-MM-DD`, timestamps como `TEXT` ISO completo, booleanos `INTEGER` com
`CHECK (active IN (0,1))`, `CHECK` de formato de data com `GLOB`.

| Migration | Tabelas / objetos |
|---|---|
| `0001_create_users.sql` | `users` (telegram_id único, timezone, onboarding_completed) |
| `0002_create_auth_sessions.sql` | `auth_sessions` (token_hash 64 hex, user_id CASCADE, expires_at, revoked_at) + 2 índices |
| `0003_create_telegram_updates.sql` | `telegram_updates` (update_id PK, status, attempts, processing_token, last_error_code) + 2 índices |
| `0004_enforce_user_flags.sql` | Trigger que aborta `onboarding_completed` fora de (0,1) |
| `0005_create_habits.sql` | `categories` (8 seeds), `habits`, `habit_schedule`, `habit_frequency_history`, `habit_library` (15 seeds) + triggers de frequência |
| `0006_create_habit_logs.sql` | `habit_logs` (UNIQUE `(habit_id, log_date)`, status DONE/NOT_DONE) + 2 índices |
| `0007_create_notification_settings.sql` | `notification_settings` (2 lembretes com CHECK de formato), `notification_history` (UNIQUE usuário/tipo/data) |
| `0008_create_gamification.sql` | `points_history` (UNIQUE `(user_id, idempotency_key)`), `achievements` (3 seeds), `user_achievements` |
| `0009_create_goals.sql` | `goals` (goal_type, metric, period_start/end, active) + índice |

Pontos de atenção do modelo (verificados por análise):

- `habit_logs`, `points_history` e `user_achievements` referenciam `users(id)`
  **sem** `ON DELETE CASCADE` (diferente das demais). Por isso o smoke remoto
  exige limpeza manual na ordem: `goals` → `points_history` →
  `user_achievements` → `habit_logs` → `users`.
- `habits.category_id`, `habit_library.category_id` e `goals.habit_id`
  referenciam tabelas sem `ON DELETE` explícito (comportamento padrão do
  SQLite: `NO ACTION`). Na prática, o app nunca exclui `categories` e apenas
  arquiva hábitos (`active = 0`), então nenhuma meta ou hábito é removido em
  cascata.
- `goals.habit_id` referencia `habits(id)`; arquivar hábito não apaga meta.

Detalhamento em `docs/DATABASE.md` (208 linhas). Nota: esse documento descreve
16 tabelas, incluindo `user_settings`, que está **planejada mas não
implementada** — o estado efetivo é o das 15 tabelas acima.

---

## 6. Estrutura de pastas

```text
Verde21/
├── # DOCUMENTO MESTRE DO PROJETO.txt   Especificação mestra (1.150 linhas, 25 capítulos)
├── README.md                           Resumo do projeto, stack e comandos
├── index.html                          Entry HTML do Vite
├── package.json                        Scripts, dependências, engines (Node >= 22)
├── wrangler.toml                       Configuração dos 4 ambientes (base + 3 envs)
├── eslint.config.js                    Regras ESLint (flat config)
├── vite.config.ts                      Build do frontend + proxy /api em dev
├── vitest.config.ts                    Testes com plugin Cloudflare (D1 em memória)
├── tsconfig.app.json                   Frontend (strict + exactOptionalPropertyTypes)
├── tsconfig.worker.json                Backend + shared + tests (strict)
├── tsconfig.tools.json                 Config Vite/Vitest
├── .env.example                        Referência de variáveis (sem segredos)
├── .dev.vars.example                   Referência de secrets (sem segredos)
├── .gitignore                          Ignora .dev.vars*, .prod.vars, dist, .wrangler
├── public/
│   └── _headers                        Headers de segurança dos assets estáticos
├── database/migrations/                9 migrations D1 versionadas
├── docs/
│   ├── PRD.md                          Requisitos e regras de negócio do MVP
│   ├── API.md                          Contrato REST completo
│   ├── ARCHITECTURE.md                 Componentes, fluxos, segurança, observabilidade
│   ├── DATABASE.md                     Modelo D1, índices, regras de integridade
│   ├── DEVELOPMENT.md                  Fases, comandos, ambientes e deploy
│   ├── HOMOLOGACAO.md                  Relatório de homologação (18 critérios)
│   └── DIAGNOSTICO.md                  Este documento
├── prompts/
│   └── PHASE-1-FOUNDATION.md           Prompt original da Fase 1
├── scripts/                            Ferramentas operacionais (Node ESM)
│   ├── deploy-config.mjs               Leitura do wrangler.toml + regras do preflight
│   ├── validate-deploy.mjs             CLI do preflight
│   ├── deploy.mjs                      preflight → verify → wrangler deploy
│   ├── migrate.mjs                     preflight → wrangler d1 migrations apply --remote
│   ├── smoke-local.mjs                 37 checagens contra base local ou remota
│   ├── check-secrets.mjs               Scan de segredos no working tree + histórico Git
│   ├── check-bundle.mjs                Scan de segredos no bundle dist/
│   └── run-npm.mjs                     Wrapper de execução npm (Windows)
├── shared/                             Código isomórfico entre frontend e Worker
│   ├── lib/                            dates.ts, habits.ts, logs.ts, notifications.ts, gamification.ts
│   └── types/                          api.ts, habits.ts, logs(→habits), notifications.ts,
│                                       gamification.ts, goals.ts, analytics.ts, telegram.ts
├── src/                                Frontend React
│   ├── main.tsx                        Bootstrap React StrictMode
│   ├── App.tsx                         Orquestra sessão, onboarding e abas
│   ├── app/                            AppShell, BottomNavigation, navigation.ts
│   ├── pages/                          TodayPage, CalendarPage, ProgressPage, ProfilePage, OnboardingPage
│   ├── components/                     HabitEditor, HabitList, GoalEditor, WeekStrip, Error/Loading
│   │   ├── charts/                     5 gráficos Recharts
│   │   └── ui/                         Button, Card, Badge, Modal, ProgressBar, SectionTitle, EmptyState
│   ├── hooks/                          useAuthenticatedUser, useHabits, useDailySummary, useCalendar,
│   │                                   useGamification, useGoals, useAnalytics,
│   │                                   useNotificationSettings, useAppSection
│   ├── services/                       api.ts (951 linhas, cliente + validadores), telegram.ts
│   ├── lib/                            dates.ts, habitStates.ts, progress.ts
│   ├── styles/index.css                Tokens semânticos + mapeamento --tg-theme-*
│   └── types/                          telegram-web-app.d.ts
├── worker/                             Backend Cloudflare Worker
│   ├── index.ts                        Fetch + export scheduled
│   ├── app.ts                          Todas as rotas, CORS, headers, 405, 404
│   ├── config.ts                       Leitura/validação de env e configuração
│   ├── env.ts                          Tipagem dos bindings
│   ├── routes/                         auth, health, me, habits, logs, notifications,
│   │                                   gamification, goals, analytics, telegramWebhook
│   ├── services/                       sessions, users, habits, logs, notifications,
│   │                                   gamification, goals, analytics, telegramUpdates
│   ├── validation/                     habits, logs, notifications, gamification, goals
│   ├── middleware/                     auth.ts, cors.ts
│   ├── telegram/                       auth.ts (HMAC), webhook.ts (schema/limite), bot.ts (Bot API)
│   ├── lib/                            auth, crypto, errors, logger, responses
│   └── scheduled.ts                    Rotina do cron de notificações
└── tests/
    ├── unit/                           16 arquivos (regras puras, validações, UI utils)
    ├── integration/                    14 arquivos (Worker real + D1 em memória)
    ├── node/                           5 arquivos (node:test: deploy, segurança, design system)
    ├── helpers/                        env.ts, telegram.ts (vetores de initData)
    └── setup/                          apply-migrations.ts
```

### 6.1 Inventário por tamanho (linhas de código)

| Área | Arquivos | Linhas (aprox.) |
|---|---|---|
| `worker/` | 40 | ~5.000 |
| `src/` | 45 | ~5.700 |
| `shared/` | 13 | ~1.020 |
| `tests/` | 38 | ~5.900 |
| `scripts/` | 8 | ~900 |
| `database/migrations/` | 9 | ~250 |
| `docs/` | 7 | ~1.500 |

Maiores arquivos isolados: `src/services/api.ts` (951),
`worker/services/habits.ts` (468), `worker/services/analytics.ts` (447),
`worker/services/logs.ts` (445), `src/pages/ProgressPage.tsx` (441),
`scripts/smoke-local.mjs` (441), `worker/validation/goals.ts` (316).

---

## 7. Stack e versões

| Camada | Tecnologia | Versão |
|---|---|---|
| Frontend | React + React DOM | 19.3.1 |
| Build | Vite | 8.4.2 |
| Estilo | Tailwind CSS (`@tailwindcss/vite`) | 4.3.5 |
| Gráficos | Recharts | 3.11.3 |
| Backend | Hono (Cloudflare Workers) | 5.0.2 |
| Banco | Cloudflare D1 (SQLite) | — |
| Agendamento | Cron Triggers (slots dos lembretes) | — |
| Telegram | Bot API + Web Apps | — |
| Testes | Vitest + `@cloudflare/vitest-pool` (plugin) | 5.1.2 / 1.11.3 |
| Testes Node | `node:test` (nativo) | Node 24 |
| Tipos | TypeScript estrito | ~5.9.3 |
| Lint | ESLint + typescript-eslint + react-hooks | 10.17.0 |
| Cloudflare CLI | Wrangler | 4.173.1 |
| Runtime | Node | >= 22 |

Dependências de produção: apenas 4 (`hono`, `react`, `react-dom`, `recharts`).
Tudo o mais é `devDependency`.

### 7.1 Regras do TypeScript

`strict`, `noUnusedLocals`, `noUnusedParameters`,
`noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports` e
`exactOptionalPropertyTypes` (apenas em `app` e `worker`). Três projetos
separados (`app`, `worker`, `tools`) para evitar vazamento de tipos de DOM no
Worker.

### 7.2 Comandos

```bash
npm run dev              # Vite em http://localhost:5173
npm run dev:worker       # build + wrangler dev em http://localhost:8787
npm run db:migrate:local # migrations no D1 local
npm test                 # vitest run + node --test
npm run test:node        # apenas os 6 arquivos node:test
npm run typecheck        # 3 projetos tsc
npm run build            # dist/
npm run lint             # eslint
npm run check:secrets    # working tree + histórico Git
npm run test:bundle      # scan de segredos no dist/
npm run verify           # lint + typecheck + secrets + build + testes + bundle
npm run smoke:local      # 37 checagens (--base-url e --vars para ambiente remoto)
npm run validate:deploy -- <env>
npm run db:migrate:remote -- <env>
npm run deploy:<env>     # development | staging | production
```

---

## 8. Testes

| Suíte | Arquivos | Testes | Foco |
|---|---|---|---|
| `tests/unit` (Vitest) | 16 | — | Datas, calendário, agenda, estados de log, gamificação, janelas de notificação, validações de hábitos/metas/notificações, HMAC do Telegram, token de sessão, ambiente, logger, navegação, progresso |
| `tests/integration` (Vitest + D1 em memória) | 14 | — | Worker real: API base, usuários, sessões, segurança, hábitos, schema de hábitos, logs, metas/analytics, gamificação, preferências, rotina de notificação, recuperação de notificação, multiusuário, webhook |
| `tests/node` (`node:test`) | 5 | 18 | Preflight de deploy, scripts de deploy/migração, tokens do design system, headers/scanners de segurança, utilitários do smoke |
| **Total** | **35** | **297** | — |

Detalhe: 293 testes Vitest (31 arquivos) + 21 testes Node (6 arquivos).

### 8.1 Suítes de segurança e isolamento (Fase 8)

`tests/integration/security.test.ts` (17 casos): autenticação obrigatória em 18
rotas, token inválido, schema diferente de `Bearer`, origem proibida → 403,
cabeçalhos de segurança, 405, 404, `initData` adulterado/expirado, payload
grande → 413, segredo do webhook, vazamento de segredos, tentativas de
injeção SQL.

`tests/integration/multi-user.test.ts` (4 casos): isolamento de hábitos,
registros, metas, pontos, indicadores e preferências entre usuários.

`tests/integration/notification-recovery.test.ts` (4 casos): falha vira
`FAILED`, reenvio dentro de 30 min, `SENT`/`SKIPPED` nunca repetem, fora da
janela o histórico é preservado.

### 8.2 Ambiente de teste

- `vitest.config.ts` usa `@cloudflare/vitest-pool` com `remoteBindings: false`
  (Miniflare local) e carrega `database/migrations` como `TEST_MIGRATIONS`.
- `tests/setup/apply-migrations.ts` aplica as migrations no D1 em memória
  antes de cada suíte.
- As requisições de integração chamam `worker.fetch` diretamente com o binding
  D1 — é o Worker real, não mock.
- `tests/helpers/telegram.ts` gera `initData` com HMAC válido, adulterado e
  vetores fixos.

### 8.3 Lacuna de cobertura

Não existe teste automatizado de componente React (não há
`@testing-library/react`). A lógica testável foi extraída para módulos puros
(`shared/lib/*`, `shared/types/*`, `worker/validation/*`) e a validação visual
das telas é manual, feita pelo usuário no Android.

---

## 9. Ambientes e operação

| Ambiente | Worker | URL | D1 (id) | Migrations | Secrets | Webhook |
|---|---|---|---|---|---|---|
| base (local) | `habit-app` | `http://localhost:5173` / `:8787` | `habit-app-dev` | aplicadas localmente | `.dev.vars` | não |
| development | `habit-app-development` | `https://habit-app-development.fvclares.workers.dev` | `habit-app-development` (`b0e3b867-64e6-450a-8891-12a97fb32cc1`, WEUR) | 0001–0009 | `.dev.vars.development` | não |
| staging | `habit-app-staging` | `https://habit-app-staging.fvclares.workers.dev` | `habit-app-staging` (`f5e792cd-0158-46a2-a92c-b0f63dba3864`) | 0001–0009 | `.dev.vars` | registrado (inativo) |
| production | `habit-app-production` | `https://habit-app-production.fvclares.workers.dev` | `habit-app-production` (`acc76318-52e8-46ff-b64d-d4bc2a3a487c`, WEUR) | 0001–0009 | `.dev.vars.production` | **ativo** |

O bot `Verde21bot` (`@SabotagemSuporte` é o usuário real; id do bot 8558975737)
está com o webhook apontando para produção e o botão do menu abrindo a URL de
produção. Como o Telegram aceita **um webhook por bot**, staging permanece
publicado e acessível por URL, mas não recebe atualizações enquanto o
webhook estiver em produção.

### 9.1 Preflight de deploy (recusas)

`scripts/deploy-config.mjs` + `scripts/validate-deploy.mjs` bloqueiam o deploy
quando:

- o ambiente não é `development|staging|production` ou não tem seção no
  `wrangler.toml`;
- `APP_ENV` ≠ ambiente selecionado;
- `APP_BASE_URL` ausente, não-HTTPS, com placeholder, `localhost` ou sufixo
  reservado (`.example`, `.test`, `.invalid`, `.localhost`);
- `TELEGRAM_BOT_USERNAME` ausente, com placeholder ou fora de
  `^[A-Za-z0-9_]{5,32}bot$`;
- `CORS_ALLOWED_ORIGINS` vazio, origem não canônica/insegura, ou sem conter a
  origem de `APP_BASE_URL`;
- `TELEGRAM_BOT_TOKEN` ou `TELEGRAM_WEBHOOK_SECRET` presentes em `[vars]`;
- binding D1 `DB` ausente, `database_name` ausente/placeholder ou `database_id`
  fora do formato UUID.

### 9.2 Smoke remoto

`scripts/smoke-local.mjs` (37 checagens) cobre: liveness, health, criação de
sessão, perfil (válido e inválido), categorias, preferências de notificação,
biblioteca, CRUD de hábitos, registro/exclusão de log, resumo diário,
calendário, gamificação (summary/history/achievements), metas (CRUD),
analytics (6 endpoints), revogação de sessão → 401 e webhook com segredo
inválido → 401.

Execuções realizadas com sucesso em staging (37/37), produção (37/37) e
development (37/37). O usuário de smoke (`telegram_id 987654321`) é removido do
D1 remoto ao final de cada execução.

### 9.3 Scan de segredos

- `scripts/check-secrets.mjs`: varre arquivos rastreados/não rastreados não
  ignorados e **todo o histórico Git**; detecta tokens Telegram literais e
  atribuições a `TELEGRAM_BOT_TOKEN`/`TELEGRAM_WEBHOOK_SECRET` cujo valor não
  seja placeholder. Nunca imprime o valor encontrado.
- `scripts/check-bundle.mjs`: varre `dist/` (`.html`, `.js`, `.css`) procurando
  token literal ou os identificadores `TELEGRAM_BOT_TOKEN` /
  `TELEGRAM_WEBHOOK_SECRET`.
- Arquivos locais de segredo (`.dev.vars`, `.dev.vars.production`,
  `.dev.vars.development`, `.prod.vars`) estão no `.gitignore`.

### 9.4 Histórico de deploys

| Fase | Commit | Worker | Versão |
|---|---|---|---|
| 1 | `790cdb5` | staging | — |
| 2 | `8b493c6f` | staging | — |
| 3 | `b75e46a3` | staging | — |
| 4 | `f4f090aa` | staging | — |
| 5 | `9f0511f4` | staging | — |
| 6 | `a3e6e941` | staging | — |
| 7 | `601ee48f` | staging | — |
| 8 | `2156f60d` | staging | — |
| Produção | `637c86a` | production | `524dfc83-e810-4b9c-bac1-12e5e6770ef2` |
| Development | `637c86a` | development | `b51209ba-f35a-487a-8384-c3e9b62f0b9a` |

---

## 10. O que foi feito, fase a fase

| Fase | Escopo | Entregas principais | Migration |
|---|---|---|---|
| 1 — Fundação | Repo, Vite, React, Tailwind, Worker+Hono, D1, bot, sessão própria, webhook idempotente, validação de ambiente e deploy | `initData` → sessão de 30 min, header de segurança, smoke local, preflight | `0001`–`0004` |
| 2 — Interface | Design system, navegação, tela Hoje, calendário horizontal, responsividade | Tokens mapeados em `--tg-theme-*`, onboarding, `PATCH /me` | — |
| 3 — Hábitos | CRUD, biblioteca, categorias, frequências, arquivamento | 8 categorias + 15 sugestões, vigência de frequência, arquivamento sem perda de histórico | `0005` |
| 4 — Registros | Estados, logs, calendário, edição retroativa, encerramento diário | Upsert por `(habit_id, log_date)`, estados derivados, janela de 7 dias | `0006` |
| 5 — Notificações | Preferências, cron, Bot API, idempotência, histórico | 2 lembretes configuráveis em 4 horários fixos, rotina por slot, `notification_history` | `0007`, `0010` |
| 6 — Gamificação | Ledger, pontos, níveis, sequências, conquistas | +10/+20/+50/+200, 6 níveis, 3 conquistas, idempotência por chave | `0008` |
| 7 — Metas e analytics | Metas, indicadores, gráficos | CRUD de metas, 6 endpoints de analytics, 5 gráficos Recharts | `0009` |
| 8 — Homologação | Testes completos, segurança, staging, produção | 17 testes de segurança, 4 de multiusuário, 4 de recuperação, recuperação de `FAILED` em 30 min, relatório | — |

Commits por fase: 49 no total, pequenos e descritivos
(`feat:`, `docs:`, `test:`, `fix:`, `chore:`), push para `main` a cada bloco.

---

## 11. Diagnóstico de riscos e limitações

Pontos levantados na leitura do código e na operação. Classificados por
impacto.

### 11.1 Risco alto

1. **Bot e token compartilhados entre staging e produção.** O mesmo
   `TELEGRAM_BOT_TOKEN` está instalado nos três ambientes. O webhook é
   registrado por bot, então apenas um ambiente recebe atualizações. Um
   incidente de segurança (vazamento do token) atinge todos os ambientes, e o
   ambiente "development" tem poder de enviar notificações aos usuários
   reais se algum usuário real se cadastrar lá.
   *Mitigação atual*: webhook apontando para produção; secrets de webhook
   distintos por ambiente.
   *Recomendação*: bot/token exclusivo de produção + rotação do token atual.

2. **Sem reautenticação automática no frontend.** O token vive 30 min em
   memória (`useRef`) e não há refresh, retry de 401 nem callback de expiração
   (`src/services/api.ts`, `src/hooks/useAuthenticatedUser.ts:38-50`). O
   usuário que deixa o Mini App aberto por mais de 30 min recebe falhas de
   autenticação e precisa reabrir o app.

3. **Sem trilha de auditoria de escrita.** Não há registro de quem alterou
   hábitos, metas ou registros além de `updated_at`. O ledger de pontos é
   append-only, mas o resto do histórico não é.

### 11.2 Risco médio

4. **Chaves de idempotência de gamificação por data, não por ciclo.** A chave
   `streak_7:<data>` concede o marco toda vez que a sequência atinge um novo
   múltiplo de 7 **naquele dia**. Corrigir um registro antigo pode alterar o
   histórico de sequência e conceder (ou não conceder) marcos em dias passados
   de forma não óbvia para o usuário.

5. **Ausência de `ON DELETE CASCADE` em três tabelas.** `habit_logs`,
   `points_history` e `user_achievements` referenciam `users(id)` sem ação de
   cascade. A remoção de usuário (não existe rota de delete, mas há limpeza
   manual) exige ordem específica; a documentação e o smoke já refletem isso,
   mas é uma armadilha para operações futuras.

6. **Bundle único de 758 kB (215 kB gzip).** O Vite reporta chunk acima do
   limite de 500 kB. O custo é o carregamento inicial do Mini App em redes
   móveis. Não há code splitting; Recharts responde pela maior parte do peso.

7. **Validação duplicada de schema no cliente.** `src/services/api.ts` (951
   linhas) reimplementa verificadores de payload em runtime para cada resposta.
   É uma defesa boa contra drift de contrato, mas duplica trabalho e exige
   manutenção em dois lugares quando um contrato muda.

8. **Ausência de teste de componente React.** Nenhuma tela é testada
   automaticamente; regressões de UI só apareceriam na revisão manual no
   Android.

### 11.3 Risco baixo / dívida técnica

9. **`src/app/AppLayout.tsx` removido na limpeza de nível 1** — o componente não é usado; `src/App.tsx` usa `AppShell`.
10. **`src/lib/dates.ts` tem 1 linha** (reexport). `src/lib/habitStates.ts` e
    `src/lib/progress.ts` duplicam parte de `shared/lib`.
11. **Endpoint `/analytics/monthly` existe no cliente mas não é consumido por
    nenhum hook** (`src/hooks/useAnalytics.ts:64-70`).
12. **Sem cache HTTP** (`cache: "no-store"` em todas as requisições) e sem
    revalidação: a aba Evolução refaz 6+ requisições a cada troca de período.
13. **Sem limite de taxa** (rate limiting) na API. A proteção contra brute
    force de token é o TTL e a entropia do token (32 bytes), não throttling.
14. **CSP do backend é `default-src 'none'`** e vale para as respostas da API;
    a CSP mais permissiva dos assets está em `public/_headers`.
15. **O banco de produção ainda está vazio** (só o smoke, removido). O
    primeiro usuário real cria o registro no primeiro acesso pelo Telegram.

---

## 12. Pendências abertas

### 12.1 Depende de ação do usuário

| # | Pendência | Impacto |
|---|---|---|
| 1 | Criar bot/token exclusivo de produção e rotacionar o token atual no BotFather | Remove o item 11.1.1 |
| 2 | Iniciar conversa privada com o bot | Sem isso, a Telegram responde 403 e a notificação vira `FAILED` |
| 3 | Validar manualmente no Android (onboarding, hábitos, registros, gráficos, metas, notificações, tema claro/escuro) | Fecha os 7 itens da seção 6 de `docs/HOMOLOGACAO.md` |
| 4 | Contratar domínio próprio para o Mini App | Melhora confiança/performance e permite HSTS por domínio |
| 5 | Configurar idade mínima do usuário no BotFather | O bot aceita `/start` de qualquer usuário; restrição é do BotFather |

### 12.2 Técnicas (próximo bloco sugerido)

| # | Pendência | Esforço |
|---|---|---|
| 6 | Reautenticação automática no frontend (refresh do token ao receber 401) | pequeno |
| 7 | Code splitting do bundle (lazy load de Recharts e da aba Evolução) | pequeno |
| 8 | Testes de componente React (adicionar `@testing-library/react`) | médio |
| 9 | `ON DELETE CASCADE` em `habit_logs`, `points_history`, `user_achievements` (migration `0010`) | pequeno |
| 10 | Rate limiting básico por IP/token (D1 ou Cloudflare rate limiting rules) | médio |
| 11 | Trilha de auditoria de escrita | médio |
| 12 | Consolidar `src/lib/*` (análise de nível 2) | Em andamento; ver seção 15 |

---

## 13. Guia para análise externa (checklist)

Se este documento for colado em outro assistente, os pontos abaixo são os que
mais provavelmente geram análise de valor:

1. **Consistência entre estado persistido e estado derivado** — o app nunca
   grava "pendência". Verificar se algum caminho de código quebra essa
   premissa (especialmente `worker/services/logs.ts` e
   `worker/services/analytics.ts`).
2. **Idempotência em três lugares** — pontos (`idempotency_key`), notificações
   (`UNIQUE` + `UPDATE ... WHERE status='FAILED'`) e updates do Telegram
   (`update_id` + `processing_token`). Avaliar se há corrida entre execuções
   concorrentes do Cron.
3. **Janela de recuperação de 30 min** — ela depende do relógio do Worker, não
   de um campo no registro. Se o Cron falhar por mais de 30 min, a notificação
   é perdida silenciosamente (fica `FAILED` para sempre). Avaliar se deve
   existir um prazo máximo maior ou um alerta.
4. **Cálculo de sequência** — `shared/lib/gamification.ts` ignora dias neutros
   e considera o dia corrente aberto. Conferir o comportamento em fins de
   semana com hábitos `WEEKLY_TARGET`.
5. **Validação de metas** — `worker/validation/goals.ts` (316 linhas) tem
   lógica de fusão (`parseGoalPatch` + `validateMergedGoal`) reescrita para
   distinguir "valor válido" de "erro"; é o ponto mais frágil da Fase 7.
6. **Fuso horário** — todas as datas usam `America/Sao_Paulo`; não há
   abstração de timezone por usuário (a coluna existe, mas é sempre esse
   valor).
7. **Escalabilidade** — as queries de analytics fazem agregação em SQL sobre o
   D1; com histórico grande (milhares de registros por usuário) o custo da
   janela de 365 dias merece medição.
8. **Segurança** — conferir se algum caminho de escrita aceita `user_id` do
   cliente (não deve) e se a rotina de notificações pode enviar para o usuário
   errado (o `user_id` vem do join com `users`, não do payload do Telegram).
9. **Cobertura** — 314 testes automatizados, mas 0 testes de componente React.
   Listar as regressões de UI que isso deixa passar.
10. **Operação** — 3 ambientes com o mesmo bot/token; plano de rotação de
    segredo e de restauração do webhook de staging.

---

## 14. Índice dos documentos do repositório

| Arquivo | Propósito | Linhas |
|---|---|---|
| `# DOCUMENTO MESTRE DO PROJETO.txt` | Especificação mestra: visão, stack, segurança, UX, módulos, dados, API, rotinas, design system, RNF, estrutura, 8 fases, estratégia de testes, aceitação, decisões | 1150 |
| `docs/PRD.md` | Requisitos funcionais e regras de negócio do MVP | 107 |
| `docs/API.md` | Contrato REST completo, incluindo tabela de erros | 527 |
| `docs/ARCHITECTURE.md` | Componentes, fluxos, sessão, datas, cron, consistência, observabilidade | 142 |
| `docs/DATABASE.md` | Modelo D1, 16 tabelas, índices, 8 regras de integridade | 208 |
| `docs/DEVELOPMENT.md` | Fases, comandos, execução local, ambientes e deploy | 315 |
| `docs/HOMOLOGACAO.md` | Relatório de homologação: 18 critérios, cobertura, decisões, publicação | 116 |
| `docs/DIAGNOSTICO.md` | Este diagnóstico técnico | — |
| `prompts/PHASE-1-FOUNDATION.md` | Prompt original de arranque da Fase 1 | 83 |


---

## 15. Consolidação estrutural — Nível 2 (19/12/2026)

Alterações realizadas diretamente na branch `main`:

| Alteração | Resultado |
|---|---|
| Remoção de `src/lib/dates.ts` | Consumidores conhecidos passaram a importar diretamente de `shared/lib/dates` |
| Consolidação de `ErrorState.tsx` e `LoadingState.tsx` | Substituídos por `src/components/StatusState.tsx`, com estados discriminados de loading e error |
| Remoção de `src/hooks/useAppSection.ts` | Estado de navegação localizado diretamente em `src/App.tsx` |

Os componentes de gráficos, editores, hooks de domínio, serviços e módulos de regras
foram preservados. Eles possuem responsabilidades distintas e não devem ser
fundidos apenas para reduzir a quantidade de arquivos.

**Validação pendente:** as alterações foram gravadas no GitHub, mas não foi
executado `npm run verify` nesta etapa. A remoção de `src/lib/dates.ts`
depende de confirmar que não existem outros consumidores além dos arquivos
atualizados. Antes de publicar, executar lint, typecheck, testes e build.
