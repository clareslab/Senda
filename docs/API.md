# API REST — `/api/v1`

## Padrões

- JSON em todas as respostas.
- Datas de negócio em `YYYY-MM-DD`.
- Horários locais em `HH:mm`.
- Erros padronizados.
- Autenticação protegida por `Authorization: Bearer <session-token>`.
- A troca de `initData` por sessão ocorre em `POST /auth/session`.
- Respostas autenticadas usam `Cache-Control: no-store, private`.
- Identidade obtida no backend; nunca aceitar `user_id` do cliente como autoridade.

Resposta de sucesso:
```json
{ "success": true, "data": {}, "error": null }
```

Resposta de erro:
```json
{
  "success": false,
  "data": null,
  "error": { "code": "VALIDATION_ERROR", "message": "Dados inválidos." }
}
```

As rotas de hábitos, registros, metas, gamificação e analytics abaixo são o
contrato de roadmap das fases futuras. Na Fase 7, estão implementadas `/live`,
`/health`, `/auth/session`, `/me` (leitura e atualização do onboarding),
`/telegram/webhook`, `/habits` (CRUD e arquivamento), `/categories`,
`/habit-library`, `/logs`, `/habits/:id/logs/:date`, `/daily-summary`,
`/calendar`, `/notifications/settings`, `/gamification/summary`,
`/gamification/history`, `/achievements`, `/goals` (CRUD) e `/analytics`
(overview, daily, habits, categories, weekly e monthly).

## Operação

### `GET /live`

Liveness do processo. Responde `200` sem depender do D1, da rede ou da
configuração remota.

```json
{ "success": true, "data": { "status": "alive" }, "error": null }
```

### `GET /health`

Readiness. Responde `200` somente quando o ambiente, os secrets e as tabelas
D1 da Fase 1 estão disponíveis. Caso contrário, responde `503
SERVICE_UNAVAILABLE` sem expor detalhes da falha.

## Sessões

### `POST /auth/session`

Troca o `initData` assinado do Telegram por uma sessão própria. Exige o
cabeçalho `X-Telegram-Init-Data`; `initData` não é aceito no corpo, query string
ou em logs.

O `auth_date` deve ter no máximo 3600 segundos. A resposta contém um token
opaco aleatório e sua expiração, ambos com `Cache-Control: no-store, private`.

```json
{
  "success": true,
  "data": {
    "token": "token-opaco-de-32-bytes-em-base64url",
    "expiresAt": "2026-12-12T18:30:00.000Z"
  },
  "error": null
}
```

O D1 armazena somente o hash SHA-256 do token. O token não é reutilizado como
`initData` nas rotas protegidas.

### `DELETE /auth/session`

Revoga a sessão identificada por `Authorization: Bearer <session-token>`. A
operação é idempotente.

## Usuário

### `GET /me`
Retorna perfil mínimo e estado do onboarding.

A identidade vem exclusivamente da sessão validada no backend. Nenhum
parâmetro de cliente (`user_id`, `telegram_id`) é aceito ou considerado.

Resposta:

```json
{
  "success": true,
  "data": {
    "firstName": "Ana",
    "username": "ana",
    "timezone": "America/Sao_Paulo",
    "onboardingCompleted": false,
    "createdAt": "2026-12-12T18:00:00.000Z",
    "updatedAt": "2026-12-12T18:00:00.000Z"
  },
  "error": null
}
```

O usuário é criado no primeiro acesso válido e reutilizado nos acessos seguintes
(upsert por `telegram_id`).

### `PATCH /me`
Atualiza somente campos permitidos. Na Fase 2, o único campo aceito é o estado
do onboarding; `telegram_id` não pode ser alterado.

Body:
```json
{ "onboardingCompleted": true }
```

Regras:
- Exige sessão válida (`Authorization: Bearer <session-token>`).
- `onboardingCompleted` deve ser booleano; qualquer outro tipo responde `400
  VALIDATION_ERROR`.
- A identidade vem exclusivamente da sessão validada no backend.
- Responde com o perfil atualizado, no mesmo formato de `GET /me`.

## Hábitos

### `GET /habits`
Query opcional: `include_archived=true` para listar também os hábitos
arquivados. Retorna apenas os hábitos do usuário autenticado.

```json
{
  "success": true,
  "data": {
    "habits": [
      {
        "id": 12,
        "name": "Caminhar",
        "description": "Trinta minutos",
        "icon": "🚶",
        "categoryId": 2,
        "categoryCode": "exercicio",
        "categoryName": "Exercício",
        "categoryIcon": "🏋️",
        "frequencyType": "WEEKDAYS",
        "weekdays": [1, 3, 5],
        "weeklyTarget": null,
        "active": true,
        "startDate": "2026-12-14",
        "endDate": null,
        "createdAt": "2026-12-14T12:00:00.000Z",
        "updatedAt": "2026-12-14T12:00:00.000Z"
      }
    ]
  },
  "error": null
}
```

### `POST /habits`
Body:
```json
{
  "name": "Caminhar",
  "description": null,
  "icon": "🚶",
  "category_id": 2,
  "frequency_type": "WEEKDAYS",
  "weekdays": [1, 3, 5],
  "weekly_target": null,
  "start_date": "2026-12-12"
}
```

Regras:
- `name` obrigatório (até 80 caracteres); `description` até 280; `icon` até 40.
- `category_id` obrigatório e precisa existir entre as categorias ativas.
- `frequency_type` é `DAILY`, `WEEKDAYS` ou `WEEKLY_TARGET`.
- `weekdays` é obrigatório apenas com `WEEKDAYS` (dias de 1, segunda, a 7,
  domingo) e `weekly_target` apenas com `WEEKLY_TARGET` (de 1 a 7).
- `start_date` opcional, padrão o dia local de São Paulo; não pode ser anterior a
  hoje nem superior a 365 dias.
- Resposta `201` com o hábito criado.

### `GET /habits/:id`
Retorna um hábito pertencente ao usuário autenticado. Hábito de outro usuário
responde `404 HABIT_NOT_FOUND`.

### `PATCH /habits/:id`
Atualiza campos permitidos: `name`, `description`, `icon`, `category_id` e a
frequência. Mudança de frequência exige `frequency_type` e a configuração
correspondente (`weekdays` ou `weekly_target`) e pode usar `effective_from` para
definir a vigência.

Regras:
- A frequência antiga é encerrada em `effective_from` e a nova configuração
  começa na mesma data; o histórico anterior não é reescrito.
- `effective_from` não pode ser anterior a hoje nem anterior ao início do hábito.
- Registros de dias anteriores permanecem intactos.

### `DELETE /habits/:id`
Arquiva, não apaga definitivamente. Marca `active = false`, define `end_date` com
a data local e mantém o histórico de frequência e os registros. A operação é
idempotente.

### `GET /categories`
Retorna as categorias ativas mantidas pelo sistema.

### `GET /habit-library`
Retorna biblioteca categorizada mantida pelo sistema, com a frequência sugerida
de cada item.

## Registros e calendário

### `GET /logs?from=YYYY-MM-DD&to=YYYY-MM-DD`
Consulta registros do usuário dentro do período. Sem parâmetros, retorna os
últimos 30 dias. O intervalo não pode passar de 366 dias.

```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "habitId": 12,
        "habitName": "Caminhar",
        "logDate": "2026-12-14",
        "status": "DONE",
        "source": "USER",
        "updatedAt": "2026-12-14T18:00:00.000Z"
      }
    ],
    "from": "2026-11-14",
    "to": "2026-12-14"
  },
  "error": null
}
```

### `PUT /habits/:id/logs/:date`
Body:
```json
{ "status": "DONE" }
```
ou
```json
{ "status": "NOT_DONE" }
```

Regras:
- Verificar propriedade e aplicabilidade do hábito na data, considerando a
  frequência vigente naquele dia.
- Permitir hoje e seis dias anteriores; datas futuras ou mais antigas
  respondem `400 LOG_DATE_NOT_EDITABLE`.
- Rejeitar dias em que o hábito não estava previsto com `400
  HABIT_NOT_APPLICABLE`.
- Upsert usando unicidade `(habit_id, log_date)`.
- Resposta `200` com `{ "status": ..., "state": ... }`, sendo `state` o estado
  diário derivado.

### `DELETE /habits/:id/logs/:date`
Remove o registro do dia. O estado volta ao valor derivado (pendente, encerrado
sem registro ou não previsto).

### `GET /calendar?from=YYYY-MM-DD&to=YYYY-MM-DD`
Retorna estado e progresso diário para o intervalo. Sem parâmetros, retorna o
mês corrente. Cada dia traz `completed`, `scheduled`, `percentage` e
`isComplete`.

### `GET /daily-summary?date=YYYY-MM-DD`
Retorna hábitos previstos, estados e progresso do dia. Sem parâmetro, usa a
data local de São Paulo.

```json
{
  "success": true,
  "data": {
    "date": "2026-12-14",
    "habits": [
      {
        "habitId": 12,
        "name": "Caminhar",
        "icon": "🚶",
        "categoryId": 2,
        "frequencyType": "DAILY",
        "state": "DONE",
        "logStatus": "DONE",
        "canEdit": true
      }
    ],
    "progress": {
      "completed": 1,
      "scheduled": 2,
      "percentage": 50,
      "isComplete": false,
      "isEmpty": false
    }
  },
  "error": null
}
```

Estados derivados: `PENDING` (sem registro, dia aberto), `DONE`, `NOT_DONE`,
`UNRECORDED_CLOSED` (dia encerrado sem registro) e `NOT_APPLICABLE` (hábito não
previsto na data).

## Notificações

### `GET /notifications/settings`
Retorna horários e ativações. Na primeira consulta, cria as preferências com
os padrões do PRD: principal às `20:00` e secundária às `08:00`, ambas ativas.

```json
{
  "success": true,
  "data": {
    "settings": {
      "primaryEnabled": true,
      "primaryTime": "20:00",
      "secondaryEnabled": true,
      "secondaryTime": "08:00"
    }
  },
  "error": null
}
```

### `PUT /notifications/settings`
Body:
```json
{
  "primaryEnabled": true,
  "primaryTime": "14:00",
  "secondaryEnabled": false,
  "secondaryTime": "08:00"
}
```

Regras:
- Atualização parcial: envie apenas os campos que mudam.
- Horários no formato `HH:MM`.
- Apenas os quatro horários padronizados são aceitos: `08:00`, `14:00`, `20:00`
  e `22:00`. Qualquer outro valor é recusado com `VALIDATION_ERROR`.
- Os horários principal e secundário devem ser diferentes quando ambos estão
  ativos, para evitar lembretes redundantes.

### Envio programado
As notificações são enviadas por um Cron do Worker restrito aos horários
padronizados (`0,5,10,15,20,25 0,1,10,11,16,17,22,23 * * *` em UTC, o que
cobre as quatro opções nos fusos `UTC-3` e `UTC-2`). Cada execução calcula o
horário local `America/Sao_Paulo`; fora das janelas dos lembretes a rotina
encerra sem consultar o banco. Dentro da janela, apenas os usuários cujo
horário configurado corresponde ao slot atual são selecionados.

O envio é idempotente por usuário, tipo e data local (`notification_history`),
a secundária só é enviada quando existem hábitos pendentes no dia e falhas ficam
registradas como `FAILED`. Uma falha é recuperada: o registro `FAILED` é
reivindicado novamente em até 30 minutos do horário configurado, com
reivindicação atômica no D1. Envios `SENT` e `SKIPPED` nunca são repetidos.

## Gamificação

### `GET /gamification/summary`
Retorna pontos, nível, sequência atual e recorde.

```json
{
  "success": true,
  "data": {
    "summary": {
      "points": 30,
      "level": 1,
      "levelName": "Iniciante",
      "currentLevelPoints": 0,
      "nextLevelPoints": 300,
      "pointsToNextLevel": 270,
      "currentStreak": 1,
      "bestStreak": 1,
      "completedDays": 1
    }
  },
  "error": null
}
```

Regras:
- Pontuação por evento: hábito realizado `+10`, dia completo `+20`, sequência de
  7 dias `+50` (também a cada novo múltiplo de 7) e sequência de 30 dias `+200`
  (também a cada novo múltiplo de 30).
- Níveis: Iniciante `0`, Consistente `300`, Disciplinado `800`, Determinado
  `1500`, Imparável `3000`, Mestre dos Hábitos `5000`.
- O ledger é histórico: cada evento tem uma chave de idempotência por usuário,
  portanto registros repetidos não duplicam pontos e correções não removem
  pontos já concedidos.
- Um dia sem hábitos previstos não interrompe a sequência; o dia corrente ainda
  aberto não conta como falha.

### `GET /gamification/history?limit=50&cursor=...`
Retorna ledger paginado.

```json
{
  "success": true,
  "data": {
    "entries": [
      {
        "id": 12,
        "eventType": "DAY_COMPLETE",
        "points": 20,
        "description": "Dia completo",
        "referenceId": "2026-12-14",
        "createdAt": "2026-12-14T13:20:00.000Z"
      }
    ],
    "nextCursor": "12"
  },
  "error": null
}
```

Regras:
- `limit` padrão `50` e máximo `100`.
- `cursor` é o `id` do último item da página anterior.

### `GET /achievements`
Retorna conquistas disponíveis e desbloqueadas.

```json
{
  "success": true,
  "data": {
    "achievements": [
      {
        "code": "first_habit_done",
        "name": "Primeiro passo",
        "description": "Você registrou a primeira realização.",
        "icon": "🌱",
        "unlockedAt": "2026-12-14T13:20:00.000Z"
      }
    ]
  },
  "error": null
}
```

## Metas

### `GET /goals`
Lista metas do usuário.

```json
{
  "success": true,
  "data": {
    "goals": [
      {
        "id": 1,
        "title": "Caminhar três vezes",
        "goalType": "HABIT",
        "habitId": 12,
        "targetValue": 3,
        "metric": "COMPLETIONS",
        "periodStart": "2026-12-14",
        "periodEnd": "2026-12-20",
        "active": true,
        "progress": 1,
        "percentage": 33,
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-14T13:20:00.000Z",
        "updatedAt": "2026-12-14T13:20:00.000Z"
      }
    ]
  },
  "error": null
}
```

Regras:
- `goalType`: `HABIT` (individual, exige `habitId`), `WEEKLY` ou `MONTHLY`.
- `metric`: `COMPLETIONS` (realizações), `COMPLETE_DAYS` (dias completos) ou
  `PERCENTAGE` (consistência).
- `status`: `IN_PROGRESS`, `COMPLETED`, `NOT_ACHIEVED` ou `CLOSED`.
- O progresso considera apenas o intervalo até hoje; dias futuros não
  reduzem o percentual.
- Metas encerradas continuam na listagem.

### `POST /goals`
Body:
```json
{
  "title": "Caminhar três vezes",
  "goal_type": "HABIT",
  "habit_id": 12,
  "target_value": 3,
  "metric": "COMPLETIONS",
  "period_start": "2026-12-14",
  "period_end": "2026-12-20"
}
```

Regras:
- `title` obrigatório (até 80 caracteres).
- `targetValue` inteiro positivo; no máximo 100 quando `metric` é
  `PERCENTAGE`.
- `periodStart` e `periodEnd` são datas `YYYY-MM-DD`; o período não pode estar
  no passado.
- Duração máxima do período: 7 dias para `WEEKLY`, 31 dias para `MONTHLY` e
  366 dias para `HABIT`.
- `habitId` deve pertencer ao usuário.

### `PATCH /goals/:id`
Atualiza meta pertencente ao usuário. Aceita `title`, `habitId`, `targetValue`,
`metric`, `periodStart` e `periodEnd`. O `goalType` não pode ser alterado
depois da criação. Ao validar o período atualizado, metas com período já
encerrado continuam editáveis.

### `DELETE /goals/:id`
Encerra ou arquiva a meta, preservando histórico. A meta passa a ter
`active: false` e `status: "CLOSED"`.

## Analytics

- `GET /analytics/overview?period=week|month|all`
- `GET /analytics/daily?from=...&to=...`
- `GET /analytics/habits?from=...&to=...`
- `GET /analytics/categories?from=...&to=...`
- `GET /analytics/weekly?from=...&to=...`
- `GET /analytics/monthly?from=...&to=...`

### `GET /analytics/overview`
Retorna os indicadores do período escolhido (`week` = semana atual, `month` =
mês atual, `all` = desde o primeiro hábito) somados à pontuação e às
sequências.

```json
{
  "success": true,
  "data": {
    "overview": {
      "period": "week",
      "from": "2026-12-14",
      "to": "2026-12-14",
      "totalCompletions": 3,
      "totalScheduled": 5,
      "completeDays": 2,
      "consistency": 60,
      "activeDays": 5,
      "points": 30,
      "level": 1,
      "levelName": "Iniciante",
      "currentStreak": 2,
      "bestStreak": 4
    }
  },
  "error": null
}
```

### Demais visões de analytics
- `daily`: uma linha por dia com `completed`, `scheduled`, `percentage` e
  `isComplete`.
- `habits`: uma linha por hábito com realizações, previsto e percentual.
- `categories`: uma linha por categoria com realizações, previsto e percentual.
- `weekly` e `monthly`: agregam o período em semanas (segunda a domingo) e em
  meses, com realizações, dias completos, previsto e percentual.

Regras:
- O intervalo padrão é dos últimos 30 dias e não pode passar de 366 dias.
- `from` não pode ser posterior a `to`.
- Percentuais consideram apenas os dias em que o hábito estava previsto.

## Endpoints internos

Rotinas Cron não devem ser expostas como endpoints públicos sem autenticação própria. Preferir handlers internos do Worker acionados pelo evento scheduled. Se for necessário endpoint operacional, proteger com segredo separado, rotação e validação rigorosa.

### `POST /telegram/webhook`

Recebe as atualizações do Telegram Bot API (Fase 1). Substitui o prefixo
`/api/v1` pelo caminho completo: `POST /api/v1/telegram/webhook`.

- Exige o cabeçalho `X-Telegram-Bot-Api-Secret-Token` igual a `TELEGRAM_WEBHOOK_SECRET`; caso contrário responde `401 INVALID_WEBHOOK_SECRET`.
- Aceita no máximo 100.000 bytes e valida a estrutura do update em runtime.
- Processa somente mensagens privadas.
- Aceita `/start` e `/start@<username-do-próprio-bot>`; menções a outros bots são ignoradas.
- O comando responde com mensagem de boas-vindas e botão `web_app` apontando para `APP_BASE_URL`.
- `update_id` é deduplicado no D1 com estados `PROCESSING`, `COMPLETED` e `FAILED`.
- Uma execução concorrente do mesmo update não repete o envio; uma falha pode ser recuperada na próxima entrega.

## Códigos de erro (Fases 1 a 7)

| Código | HTTP | Origem |
|---|---|---|
| `AUTH_REQUIRED` | 401 | Cabeçalho de autenticação ausente. |
| `INVALID_AUTH_DATA` | 401 | Assinatura inválida, payload malformado ou `auth_date` inconsistente. |
| `AUTH_EXPIRED` | 401 | `auth_date` com mais de 3600 segundos. |
| `SESSION_INVALID` | 401 | Token de sessão inválido, expirado ou revogado. |
| `AUTH_NOT_CONFIGURED` | 500 | `TELEGRAM_BOT_TOKEN` ausente no ambiente do Worker. |
| `ENVIRONMENT_INVALID` | 500 | Configuração pública ou secret do ambiente inválida. |
| `SERVICE_UNAVAILABLE` | 503 | Ambiente, secrets ou schema D1 indisponíveis. |
| `FORBIDDEN_ORIGIN` | 403 | Origem fora de `CORS_ALLOWED_ORIGINS` e da `APP_BASE_URL`. |
| `INVALID_WEBHOOK_SECRET` | 401 | Segredo do webhook do Telegram inválido. |
| `INVALID_REQUEST` | 400 | Corpo da requisição inválido. |
| `VALIDATION_ERROR` | 400 | Payload ou intervalo fora das regras aceitas. |
| `CATEGORY_NOT_FOUND` | 400 | Categoria inexistente ou inativa. |
| `HABIT_NOT_FOUND` | 404 | Hábito inexistente ou de outro usuário. |
| `GOAL_NOT_FOUND` | 404 | Meta inexistente ou de outro usuário. |
| `LOG_DATE_NOT_EDITABLE` | 400 | Data fora da janela de hoje e seis dias anteriores. |
| `HABIT_NOT_APPLICABLE` | 400 | Hábito não previsto na data do registro. |
| `PAYLOAD_TOO_LARGE` | 413 | Atualização do Telegram acima de 100.000 bytes. |
| `UPDATE_IN_PROGRESS` | 409 | A mesma atualização já está em processamento. |
| `METHOD_NOT_ALLOWED` | 405 | Método HTTP não suportado na rota. |
| `NOT_FOUND` | 404 | Rota inexistente. |
| `TELEGRAM_API_ERROR` | 502 | Falha ao chamar a Bot API. |
| `BOT_NOT_CONFIGURED` | 500 | Configuração do bot ausente no ambiente do Worker. |
| `INTERNAL_ERROR` | 500 | Erro inesperado (detalhes ficam apenas nos logs estruturados). |
