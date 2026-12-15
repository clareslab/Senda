# Homologação — Fase 8

Registro da validação do MVP antes da publicação em produção. O documento
consolida o que foi verificado de forma automatizada, o que depende de
validação manual no Telegram e o que ainda bloqueia o ambiente de produção.

Ambientes validados: `staging`
(`https://habit-app-staging.fvclares.workers.dev`, D1 `habit-app-staging`) e
`production` (`https://habit-app-production.fvclares.workers.dev`, D1
`habit-app-production`), ambos com migrations `0001` a `0010`.

## 1. Execução da verificação

```bash
npm run verify
```

O comando executa, em ordem: lint, typecheck, verificação de segredos, build,
testes (Vitest + Node) e verificação do bundle. Estado atual na homologação:

- 293 testes Vitest em 31 arquivos.
- 21 testes Node em 6 arquivos.
- Build do frontend e do Worker sem erros.

Smoke contra o ambiente publicado:

```bash
npm run smoke:local -- --base-url https://habit-app-staging.fvclares.workers.dev --vars .dev.vars
npm run smoke:local -- --base-url https://habit-app-production.fvclares.workers.dev --vars .dev.vars.production
```

37 checagens cobrindo sessão, perfil, hábitos, biblioteca, registros, resumo
diário, calendário, notificações, gamificação, metas, analytics, revogação de
sessão e webhook do Telegram. Depois da execução, o usuário de smoke
(`telegram_id 987654321`) é removido do D1 remoto.

## 2. Critérios de aceitação do MVP

| # | Critério | Evidência | Estado |
|---|---|---|---|
| 1 | Acesso pelo Telegram | Bot `Verde21bot` com botão do menu apontando para o Mini App em produção | Validado em produção |
| 2 | Autenticação validada no backend | `tests/integration/sessions.test.ts`, `tests/unit/telegram-auth.test.ts`, `tests/integration/security.test.ts` | Validado |
| 3 | Cadastro de hábitos | `tests/integration/habits-api.test.ts` | Validado |
| 4 | Seleção da biblioteca | `tests/integration/habits-api.test.ts`, `tests/integration/habits-schema.test.ts` | Validado |
| 5 | Frequências respeitadas | `tests/unit/habit-schedule.test.ts`, `tests/unit/habit-states.test.ts` | Validado |
| 6 | Registro de realização e não realização | `tests/integration/logs-api.test.ts` | Validado |
| 7 | Ausência de registro diferente de não realização | `tests/unit/log-states.test.ts` (`UNRECORDED_CLOSED` é estado derivado) | Validado |
| 8 | Consulta do calendário | `tests/integration/logs-api.test.ts`, `tests/unit/calendar-grid.test.ts` | Validado |
| 9 | Limite de edição do histórico | `tests/integration/logs-api.test.ts` (`LOG_DATE_NOT_EDITABLE`) | Validado |
| 10 | Notificações enviadas corretamente | `tests/integration/notification-routine.test.ts`, `tests/integration/notification-recovery.test.ts`, `tests/node/notification-cron.test.mjs` | Validado em staging e produção (envio real depende de conversa privada aberta com o bot) |
| 11 | Pontos e níveis calculados | `tests/unit/gamification.test.ts`, `tests/integration/gamification-api.test.ts` | Validado |
| 12 | Conquistas desbloqueadas corretamente | `tests/integration/gamification-api.test.ts` | Validado |
| 13 | Sequências calculadas corretamente | `tests/unit/gamification.test.ts` | Validado |
| 14 | Cadastro de metas | `tests/unit/goals.test.ts`, `tests/integration/goals-analytics-api.test.ts` | Validado |
| 15 | Indicadores e gráficos consistentes | `tests/integration/goals-analytics-api.test.ts` + revisão visual do usuário | Automatizado; gráficos revisados no Android |
| 16 | Isolamento por usuário | `tests/integration/multi-user.test.ts`, `tests/integration/security.test.ts` | Validado |
| 17 | Rotinas automáticas idempotentes | `tests/integration/notification-routine.test.ts`, `tests/integration/notification-recovery.test.ts` | Validado |
| 18 | Aplicativo publicado e funcional | Produção publicada (`524dfc83`), smoke 37/37 verde e botão do bot apontando para a URL de produção | Validado em produção |

## 3. Cobertura por frente

| Frente | Testes | Observações |
|---|---|---|
| Funcional | `tests/unit/*`, `tests/integration/habits-api.test.ts`, `tests/integration/logs-api.test.ts`, `tests/integration/gamification-api.test.ts`, `tests/integration/goals-analytics-api.test.ts` | Regras de negócio extraídas para módulos puros em `shared/lib/*` e `worker/validation/*` |
| Integração | `tests/integration/*` | Worker real com D1 em memória e migrations aplicadas |
| Segurança | `tests/integration/security.test.ts` | Autenticação obrigatória, token inválido, origem não permitida, cabeçalhos de segurança, método não permitido, payload grande, `initData` adulterado e expirado, tentativas de injeção |
| Multiusuário | `tests/integration/multi-user.test.ts` | Hábitos, registros, metas, pontos, indicadores e preferências isolados por usuário |
| Notificações | `tests/integration/notification-routine.test.ts`, `tests/integration/notification-recovery.test.ts`, `tests/unit/notification-schedule.test.ts`, `tests/unit/notification-settings.test.ts`, `tests/node/notification-cron.test.mjs` | Horários padronizados, slots do Cron, usuário sem pendências, desativação, falha de envio, reexecução do Cron e recuperação em até 30 minutos |
| Recuperação | `tests/integration/notification-recovery.test.ts` | Falha do Telegram vira `FAILED` e é reenviada na janela de recuperação; fora da janela o histórico é preservado |
| Deploy e configuração | `tests/node/deploy-config.test.mjs`, `tests/node/deploy-scripts.test.mjs`, `tests/node/static-security.test.mjs`, `tests/node/design-system.test.mjs`, `tests/node/notification-cron.test.mjs`, `tests/node/smoke-local.test.mjs` | Preflight, placeholders, segredos no bundle, cobertura dos slots no cron e contrato do smoke |

## 4. Decisões registradas na homologação

1. **Recuperação de notificação.** A primeira falha de envio deixava o registro
   em `FAILED` e nenhuma execução posterior o reenviava. A correção faz o
   registro `FAILED` ser reivindicado de novo dentro de 30 minutos do horário
   configurado, com reivindicação atômica no D1. Envios `SENT` e `SKIPPED`
   nunca são repetidos.
2. **Medalhas.** No escopo do MVP, conquistas e medalhas são a mesma feature:
   `achievements` guarda o catálogo (`code`, `nome`, `descrição`, `ícone`) e
   `user_achievements` registra o desbloqueio. O catálogo inicial segue o PRD
   (primeiro hábito, primeiro dia completo e primeira semana completa); novos
   itens podem entrar por seed sem alteração de código.
3. **Janela de edição.** O limite de sete dias (hoje e os seis anteriores) vale
   para registros e para a data inicial de um hábito.
4. **Indicadores.** Dias futuros não entram no previsto dos percentuais e dias
   sem hábitos previstos não quebram sequências.
5. **Horários padronizados de notificação.** Os lembretes passam a oferecer
   apenas `08:00`, `14:00`, `20:00` e `22:00`, com principal em `20:00` e
   secundário em `08:00` por padrão. O Cron deixa de rodar a cada cinco
   minutos: ele dispara apenas nas horas dos slots e, fora delas, a rotina
   encerra sem consultar o banco. Dentro da janela, apenas os usuários do
   horário atual são selecionados. A janela de recuperação de 30 minutos foi
   preservada pelas execuções de 5 em 5 minutos dentro de cada slot.

## 5. Publicação em produção

Publicação executada em 14/12/2026:

| Item | Valor |
|---|---|
| Worker | `habit-app-production` |
| URL | `https://habit-app-production.fvclares.workers.dev` |
| Versão | `524dfc83-e810-4b9c-bac1-12e5e6770ef2` |
| D1 | `habit-app-production` (`acc76318-52e8-46ff-b64d-d4bc2a3a487c`, região WEUR) |
| Migrations | `0001` a `0010` aplicadas |
| Secrets | `TELEGRAM_BOT_TOKEN` e `TELEGRAM_WEBHOOK_SECRET` instalados |
| Webhook | `https://habit-app-production.fvclares.workers.dev/api/v1/telegram/webhook` |
| Bot | `Verde21bot`, botão do menu apontando para a URL de produção |
| Smoke | 37/37 verde; usuário de smoke removido do D1 |

O ambiente `development` também foi publicado
(`https://habit-app-development.fvclares.workers.dev`, D1
`habit-app-development` com migrations `0001` a `0010` e secrets próprios).

Decisões da publicação:

1. **Bot compartilhado.** A produção usa o bot `Verde21bot`, o mesmo de staging.
   O webhook é registrado por bot, então o bot atende apenas um ambiente por
   vez: enquanto o webhook aponta para produção, staging continua publicado e
   acessível pela URL, mas não recebe atualizações do Telegram. Para voltar o
   bot ao staging, basta registrar o webhook de staging novamente.
2. **Segredos por ambiente.** `production` e `development` usam
   `TELEGRAM_WEBHOOK_SECRET` distintos (valores mantidos apenas em arquivos
   locais ignorados pelo Git: `.dev.vars.production` e `.dev.vars.development`).
3. **Banco de produção limpo.** O D1 de produção foi criado vazio e recebeu
   apenas o usuário temporário do smoke, removido ao final.

Pendências que permanecem após a publicação:

- Bot e token exclusivos de produção (recomendado) e rotação do token atual no
  BotFather.
- Domínio próprio (além de `workers.dev`) para o Mini App em produção.
- Cadastro do usuário real no D1 de produção: o primeiro acesso pelo Telegram
  cria o registro automaticamente.
- Validação manual no Android listada na seção 6.

## 6. Validação manual pendente no Telegram

1. Abrir o Mini App pelo botão do bot (agora em produção) e concluir o
   onboarding.
2. Criar hábitos com as três frequências e confirmar a faixa de 7 dias.
3. Marcar e corrigir realizeções, inclusive em dias anteriores.
4. Abrir a aba Evolução e conferir nível, indicadores, gráficos e metas.
5. Salvar as preferências de notificação na aba Perfil.
6. Confirmar o recebimento das mensagens privadas do bot no horário
   configurado.
7. Verificar a leitura do tema claro e escuro do Telegram.
