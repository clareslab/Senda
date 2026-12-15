# Habit App — Telegram Mini App

Aplicativo multiusuário de acompanhamento de hábitos, acessível pelo Telegram.

## Stack definida

- Frontend: React + TypeScript + Vite
- Estilização: Tailwind CSS
- Backend: Cloudflare Workers + Hono
- Banco: Cloudflare D1
- Agendamento: Cloudflare Cron Triggers (Fase 5)
- Integração: Telegram Bot API e Telegram Web Apps
- Gráficos: Recharts (Fase 7, instalada)
- Versionamento: GitHub — `clareslab/Senda`

Não utilizar Supabase ou Firebase.

## Documentação

- [PRD](docs/PRD.md) — requisitos e regras de negócio.
- [Arquitetura](docs/ARCHITECTURE.md) — componentes, fluxos e segurança.
- [Banco de dados](docs/DATABASE.md) — modelo D1 e migrations.
- [API](docs/API.md) — contratos REST.
- [Desenvolvimento](docs/DEVELOPMENT.md) — fases, comandos e critérios.
- [Homologação](docs/HOMOLOGACAO.md) — validação do MVP e pendências de produção.
- [Diagnóstico técnico](docs/DIAGNOSTICO.md) — panorama completo do projeto, estrutura de pastas, arquitetura, riscos e checklist para análise externa.
- [Prompt inicial do Antigravity](prompts/PHASE-1-FOUNDATION.md).

## Estado atual

**Fase 1 (Fundação) implementada e endurecida.** O frontend React/Vite e o Worker
com API `/api/v1` rodam localmente. O roteamento usa Hono. A autenticação troca
`initData` por um token de sessão opaco de 30 minutos; somente o hash SHA-256 do
token é persistido no D1. O webhook aceita mensagens privadas, valida schema e
tamanho, deduplica `update_id` e recupera falhas. As quatro migrations da Fase 1
são aplicadas automaticamente nos testes. O fluxo de sessão (criação, uso e
revogação) é validado também no runtime real com `npm run smoke:local`.

**Fase 2 (Interface) implementada.** Design system com tokens semânticos
mapeados nas variáveis do Telegram (claro e escuro), navegação inferior com
Hoje, Calendário, Evolução e Perfil, layout responsivo, tela Hoje com faixa de
sete dias, progresso do dia e estado vazio, além do onboarding inicial gravado
por `PATCH /api/v1/me`. O calendário mensal e a lista de hábitos dependem da
Fase 3.

**Fase 3 (Hábitos) implementada.** CRUD de hábitos com isolamento por usuário,
categorias e biblioteca com seed, frequências `DAILY`, `WEEKDAYS` e
`WEEKLY_TARGET`, vigência de mudanças de frequência e arquivamento que preserva
o histórico. O app permite escolher hábitos da biblioteca no onboarding e
criar, editar e arquivar hábitos pela tela Hoje.

**Fase 4 (Registros) implementada.** Registro diário com upsert por
`(habit_id, log_date)`, estados derivados (`PENDING`, `DONE`, `NOT_DONE`,
`UNRECORDED_CLOSED`, `NOT_APPLICABLE`), edição retroativa de hoje e dos seis
dias anteriores, resumo do dia e calendário do mês. A tela Hoje permite marcar
e corrigir realizeções; a tela Calendário mostra o progresso diário.

**Fase 5 (Notificações) implementada.** Preferências de lembrete principal
(padrão 20:00) e secundário (padrão 08:00) pela tela Perfil, com seleção entre
quatro horários fixos (08:00, 14:00, 20:00 e 22:00), envio por Cron do Worker
restrito aos slots dos lembretes, envio idempotente por usuário, tipo e data
local, secundária apenas quando há hábitos pendentes e histórico de entregas
(`SENT`, `FAILED`, `SKIPPED`).

**Fase 6 (Gamificação) implementada.** Ledger append-only com eventos
idempotentes (`+10` por hábito realizado, `+20` por dia completo, `+50` a cada
nova sequência de 7 dias, `+200` a cada nova sequência de 30 dias), níveis do
PRD (Iniciante a Mestre dos Hábitos), sequência atual e recorde, e conquistas
de primeiro hábito, primeiro dia completo e primeira semana completa. A aba
Evolução mostra nível, pontos, sequências, conquistas e o histórico recente.

**Fase 7 (Metas e analytics) implementada.** Metas individuais, semanais e
mensais com objetivo, progresso, percentual, período e status (em andamento,
concluída, não atingida e encerrada), preservadas no histórico. Indicadores por
período (semana, mês e histórico), por hábito e por categoria, com cinco
gráficos na aba Evolução: evolução diária, consistência semanal, desempenho por
hábito, desempenho por categoria e evolução da pontuação.

**Fase 8 (Homologação) concluída e produção publicada.** Suítes de segurança,
isolamento multiusuário e recuperação de notificações em falha; smoke de 37
checagens contra o ambiente remoto; produção publicada em
`https://habit-app-production.fvclares.workers.dev` (D1
`habit-app-production`, migrations `0001` a `0010`, secrets instalados e
webhook do bot registrado). O botão do menu do bot `Verde21bot` abre o Mini App
em produção; o ambiente `development`
(`https://habit-app-development.fvclares.workers.dev`) também está publicado
com D1 e secrets próprios. Relatório em
[docs/HOMOLOGACAO.md](docs/HOMOLOGACAO.md).

## Regras de trabalho

1. Implementar uma fase por vez.
2. Não alterar decisões de produto sem registrar a justificativa.
3. Criar migrations versionadas.
4. Validar autenticação no backend.
5. Não confiar em `user_id` enviado pelo frontend.
6. Testar isolamento multiusuário.
7. Manter pontos como ledger de eventos idempotentes.
8. Nunca apagar histórico ao arquivar um hábito.
9. Não persistir ou registrar `initData`, tokens ou secrets.

## Estrutura

```text
src/          frontend React (app, components, hooks, pages, services, types, styles)
shared/       tipos compartilhados entre frontend e Worker
worker/       API Cloudflare Worker (routes, middleware, services, telegram, lib)
database/     migrations D1 versionadas
scripts/      validação de deploy, migrations e scans de segurança
tests/        unit, integration e testes Node do preflight
```

## Configuração de ambiente

Segredos nunca são versionados. Copie `.env.example` e `.dev.vars.example` como
referência e preencha os valores localmente.

Variáveis e bindings previstos:

- `DB`: binding D1.
- `APP_ENV`: `development`, `staging` ou `production`.
- `TELEGRAM_BOT_TOKEN`: secret do Worker (`.dev.vars` localmente, `wrangler secret put` no remoto).
- `TELEGRAM_WEBHOOK_SECRET`: secret do Worker para validar `X-Telegram-Bot-Api-Secret-Token`.
- `TELEGRAM_BOT_USERNAME`: variável não secreta.
- `APP_BASE_URL`: URL pública do Mini App.
- `CORS_ALLOWED_ORIGINS`: origens autorizadas a chamar a API; deve incluir a origem de `APP_BASE_URL`.
- `VITE_API_BASE_URL`: base da API usada pelo frontend (padrão `/api/v1`).

O `initData` é aceito por no máximo 3600 segundos. A sessão própria dura 30
minutos e pode ser revogada por `DELETE /api/v1/auth/session`.

## Comandos principais

```bash
npm install
npm run dev          # frontend Vite em http://localhost:5173
npm run dev:worker   # Worker em http://localhost:8787 (build + wrangler dev)
npm run db:migrate:local
npm test             # testes Vitest e Node
npm run typecheck
npm run build
npm run lint
npm run verify       # gates completos usados pelo deploy
npm run smoke:local  # smoke test do Worker local (exige `npm run dev:worker` ativo)
```

O deploy exige uma configuração remota real e um ambiente explícito:

```bash
npm run validate:deploy -- production
npm run deploy:production
```

Detalhes em [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
