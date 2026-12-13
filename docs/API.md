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
contrato de roadmap das fases futuras. Na Fase 2, somente `/live`, `/health`,
`/auth/session`, `/me` (leitura e atualização do onboarding) e
`/telegram/webhook` estão implementadas.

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
Query opcional: `date=YYYY-MM-DD`, `include_archived=false`.

### `POST /habits`
Body:
```json
{
  "name": "Caminhar",
  "description": null,
  "category_id": 2,
  "icon": "footprints",
  "frequency_type": "WEEKDAYS",
  "weekdays": [1, 3, 5],
  "weekly_target": null,
  "start_date": "2026-12-12"
}
```

### `GET /habits/:id`
Retorna um hábito pertencente ao usuário autenticado.

### `PATCH /habits/:id`
Atualiza campos permitidos. Mudança de frequência deve preservar histórico e aplicar a partir de uma data de vigência validada.

### `DELETE /habits/:id`
Arquiva, não apaga definitivamente.

### `GET /habit-library`
Retorna biblioteca categorizada mantida pelo sistema.

## Registros e calendário

### `GET /logs?from=YYYY-MM-DD&to=YYYY-MM-DD`
Consulta registros do usuário dentro do período.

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
- Verificar propriedade e aplicabilidade do hábito.
- Permitir hoje e seis dias anteriores.
- Rejeitar datas futuras.
- Upsert usando unicidade `(habit_id, log_date)`.
- Executar avaliação de eventos pontuáveis sem duplicidade.

### `GET /calendar?from=YYYY-MM-DD&to=YYYY-MM-DD`
Retorna estado e progresso diário para o intervalo.

### `GET /daily-summary?date=YYYY-MM-DD`
Retorna hábitos previstos, estados e progresso.

## Notificações

### `GET /notifications/settings`
Retorna horários e ativações.

### `PUT /notifications/settings`
Body:
```json
{
  "primary_enabled": true,
  "primary_time": "08:00",
  "secondary_enabled": true,
  "secondary_time": "20:00"
}
```

Validar formato e evitar horários idênticos se isso gerar notificações redundantes.

## Gamificação

### `GET /gamification/summary`
Retorna pontos, nível, sequência atual e recorde.

### `GET /gamification/history?limit=50&cursor=...`
Retorna ledger paginado.

### `GET /achievements`
Retorna conquistas disponíveis e desbloqueadas.

## Metas

### `GET /goals`
Lista metas do usuário.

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

### `PATCH /goals/:id`
Atualiza meta pertencente ao usuário.

### `DELETE /goals/:id`
Encerra ou arquiva a meta, preservando histórico.

## Analytics

- `GET /analytics/overview?period=week|month|all`
- `GET /analytics/daily?from=...&to=...`
- `GET /analytics/habits?from=...&to=...`
- `GET /analytics/categories?from=...&to=...`
- `GET /analytics/weekly?from=...&to=...`
- `GET /analytics/monthly?from=...&to=...`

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

## Códigos de erro (Fase 1)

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
| `PAYLOAD_TOO_LARGE` | 413 | Atualização do Telegram acima de 100.000 bytes. |
| `UPDATE_IN_PROGRESS` | 409 | A mesma atualização já está em processamento. |
| `METHOD_NOT_ALLOWED` | 405 | Método HTTP não suportado na rota. |
| `NOT_FOUND` | 404 | Rota inexistente. |
| `TELEGRAM_API_ERROR` | 502 | Falha ao chamar a Bot API. |
| `BOT_NOT_CONFIGURED` | 500 | Configuração do bot ausente no ambiente do Worker. |
| `INTERNAL_ERROR` | 500 | Erro inesperado (detalhes ficam apenas nos logs estruturados). |
