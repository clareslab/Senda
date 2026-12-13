# Habit App — Telegram Mini App

Aplicativo multiusuário de acompanhamento de hábitos, acessível pelo Telegram.

## Stack definida

- Frontend: React + TypeScript + Vite
- Estilização: Tailwind CSS
- Backend: Cloudflare Workers
- Banco: Cloudflare D1
- Agendamento: Cloudflare Cron Triggers (Fase 5)
- Integração: Telegram Bot API e Telegram Web Apps
- Gráficos: Recharts (Fase 7)
- Versionamento: GitHub

Não utilizar Supabase ou Firebase.

## Documentação

- [PRD](docs/PRD.md) — requisitos e regras de negócio.
- [Arquitetura](docs/ARCHITECTURE.md) — componentes, fluxos e segurança.
- [Banco de dados](docs/DATABASE.md) — modelo D1 e migrations.
- [API](docs/API.md) — contratos REST.
- [Desenvolvimento](docs/DEVELOPMENT.md) — fases, comandos e critérios.
- [Prompt inicial do Antigravity](prompts/PHASE-1-FOUNDATION.md).

## Estado atual

**Fase 1 (Fundação) implementada.** O frontend React/Vite roda localmente, o Worker
com API `/api/v1` roda localmente, a migration inicial da tabela `users` foi aplicada
no D1 local, a autenticação Telegram (`initData`) é validada no backend e o bot
responde a `/start` com botão para abrir o Mini App. O deploy remoto, o D1 remoto e
o registro do webhook no Telegram dependem de credenciais e domínio externos
(descritos em `docs/DEVELOPMENT.md`).

## Regras de trabalho

1. Implementar uma fase por vez.
2. Não alterar decisões de produto sem registrar a justificativa.
3. Criar migrations versionadas.
4. Validar autenticação no backend.
5. Não confiar em `user_id` enviado pelo frontend.
6. Testar isolamento multiusuário.
7. Manter pontos como ledger de eventos idempotentes.
8. Nunca apagar histórico ao arquivar um hábito.

## Estrutura

```text
src/          frontend React (app, components, hooks, pages, services, types, styles)
shared/       tipos compartilhados entre frontend e Worker
worker/       API Cloudflare Worker (routes, middleware, services, telegram, lib)
database/     migrations D1 versionadas
tests/        unit (autenticação) e integration (API, usuários, webhook)
```

## Configuração de ambiente

Segredos nunca são versionados. Copie `.env.example` e `.dev.vars.example` como
referência e preencha os valores localmente.

Variáveis e bindings previstos:

- `DB`: binding D1.
- `TELEGRAM_BOT_TOKEN`: secret do Worker (`.dev.vars` localmente, `wrangler secret put` no remoto).
- `TELEGRAM_WEBHOOK_SECRET`: secret do Worker para validar `X-Telegram-Bot-Api-Secret-Token`.
- `TELEGRAM_BOT_USERNAME`: variável não secreta.
- `APP_BASE_URL`: URL pública do Mini App.
- `CORS_ALLOWED_ORIGINS`: origens autorizadas a chamar a API (a `APP_BASE_URL` é sempre incluída).
- `TELEGRAM_AUTH_MAX_AGE_SECONDS`: validade máxima do `auth_date` (padrão `86400`).
- `VITE_API_BASE_URL`: base da API usada pelo frontend (padrão `/api/v1`).

## Comandos principais

```bash
npm install
npm run dev          # frontend Vite em http://localhost:5173
npm run dev:worker   # Worker em http://localhost:8787 (build + wrangler dev)
npm run db:migrate:local
npm test
npm run typecheck
npm run build
```

Detalhes em [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
