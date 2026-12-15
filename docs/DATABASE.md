# Modelo de dados — Cloudflare D1

> **Escopo das Fases 1 a 7:** as migrations `0001_create_users.sql`,
> `0002_create_auth_sessions.sql`, `0003_create_telegram_updates.sql`,
> `0004_enforce_user_flags.sql`, `0005_create_habits.sql`,
> `0006_create_habit_logs.sql`, `0007_create_notification_settings.sql`,
> `0008_create_gamification.sql` e `0009_create_goals.sql` criam `users`,
> `auth_sessions`, `telegram_updates`, `categories`, `habits`,
> `habit_schedule`, `habit_frequency_history`, `habit_library`, `habit_logs`,
> `notification_settings`, `notification_history`, `points_history`,
> `achievements`, `user_achievements` e `goals`. A migration
> `0010_restrict_notification_times.sql` restringe os horários de notificação
> aos quatro valores padronizados e cria os índices de consulta por horário. A
> tabela `user_settings` ainda será criada em migration versionada na fase
> seguinte, sem antecipação de colunas.

## Convenções

- SQLite via Cloudflare D1.
- Datas de negócio: `YYYY-MM-DD`.
- Timestamps: UTC ISO 8601.
- IDs internos: `INTEGER PRIMARY KEY`.
- FKs e índices explícitos.
- `PRAGMA foreign_keys = ON` conforme suporte e configuração do ambiente.
- Toda entidade de usuário deve ser isolada por `user_id`.

## Tabelas

### users
- `id INTEGER PRIMARY KEY`
- `telegram_id TEXT NOT NULL UNIQUE`
- `first_name TEXT`
- `username TEXT`
- `timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo'`
- `onboarding_completed INTEGER NOT NULL DEFAULT 0`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

A migration `0004_enforce_user_flags.sql` cria triggers de insert e update que
aceitam somente `onboarding_completed` igual a `0` ou `1`. A migration também
falha se encontrar dados preexistentes fora desse domínio.

### auth_sessions
- `id INTEGER PRIMARY KEY`
- `token_hash TEXT NOT NULL UNIQUE` com 64 caracteres hexadecimais
- `user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE`
- `created_at TEXT NOT NULL`
- `expires_at TEXT NOT NULL`
- `revoked_at TEXT`

Somente o hash SHA-256 do token opaco é persistido. O token bruto e o `initData`
nunca são armazenados. Sessões expiram após 30 minutos e podem ser revogadas
mantendo o hash e preenchendo `revoked_at`.

### telegram_updates
- `update_id INTEGER PRIMARY KEY`
- `status TEXT NOT NULL` com `PROCESSING`, `COMPLETED` ou `FAILED`
- `attempts INTEGER NOT NULL`
- `processing_token TEXT`
- `processing_started_at TEXT`
- `completed_at TEXT`
- `last_error_code TEXT`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

O payload do Telegram não é persistido. O registro controla a reivindicação
atômica do `update_id`, evita processamentos concorrentes e permite recuperar
atualizações com estado `FAILED`.

### categories
- `id INTEGER PRIMARY KEY`
- `code TEXT NOT NULL UNIQUE`
- `name TEXT NOT NULL`
- `icon TEXT`
- `description TEXT`
- `active INTEGER NOT NULL DEFAULT 1`

Categorias iniciais são dados de seed mantidos pelo sistema.

### habits
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL REFERENCES users(id)`
- `category_id INTEGER REFERENCES categories(id)`
- `name TEXT NOT NULL`
- `description TEXT`
- `icon TEXT`
- `frequency_type TEXT NOT NULL CHECK (frequency_type IN ('DAILY','WEEKDAYS','WEEKLY_TARGET'))`
- `weekly_target INTEGER`
- `active INTEGER NOT NULL DEFAULT 1`
- `start_date TEXT NOT NULL`
- `end_date TEXT`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

Validação: `weekly_target` obrigatório e entre 1 e 7 quando `frequency_type='WEEKLY_TARGET'`.

### habit_schedule
- `id INTEGER PRIMARY KEY`
- `habit_id INTEGER NOT NULL REFERENCES habits(id)`
- `weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7)`
- `UNIQUE(habit_id, weekday)`

Usado para `WEEKDAYS`. Para outras frequências, não é necessário preencher.

### habit_frequency_history
- `id INTEGER PRIMARY KEY`
- `habit_id INTEGER NOT NULL REFERENCES habits(id)`
- `frequency_type TEXT NOT NULL CHECK (frequency_type IN ('DAILY','WEEKDAYS','WEEKLY_TARGET'))`
- `weekly_target INTEGER`
- `weekdays TEXT NOT NULL DEFAULT '[]'` com a lista JSON de dias
- `valid_from TEXT NOT NULL`
- `valid_to TEXT` exclusivo; `NULL` indica a configuração vigente
- `created_at TEXT NOT NULL`

Registra a vigência de cada configuração de frequência. Uma troca de frequência
encerra a configuração anterior em `valid_from` da nova e abre um novo período,
sem reescrever o passado. `valid_to` é sempre maior que `valid_from`.

### habit_library
- `id INTEGER PRIMARY KEY`
- `category_id INTEGER NOT NULL REFERENCES categories(id)`
- `name TEXT NOT NULL`
- `description TEXT`
- `icon TEXT`
- `frequency_type TEXT NOT NULL CHECK (frequency_type IN ('DAILY','WEEKDAYS','WEEKLY_TARGET'))`
- `weekly_target INTEGER`
- `weekdays TEXT NOT NULL DEFAULT '[]'`
- `sort_order INTEGER NOT NULL DEFAULT 0`
- `active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))`

Sugestões mantidas pelo sistema, populadas por seed na migration `0005`.

### habit_logs
- `id INTEGER PRIMARY KEY`
- `habit_id INTEGER NOT NULL REFERENCES habits(id)`
- `user_id INTEGER NOT NULL REFERENCES users(id)`
- `log_date TEXT NOT NULL`
- `status TEXT NOT NULL CHECK (status IN ('DONE','NOT_DONE'))`
- `source TEXT NOT NULL CHECK (source IN ('USER'))`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`
- `UNIQUE(habit_id, log_date)`

`UNRECORDED_CLOSED` não é gravado como log; é um estado derivado após encerramento. A API verifica também que o `user_id` corresponde ao proprietário do hábito.

### points_history
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL REFERENCES users(id)`
- `event_type TEXT NOT NULL`
- `idempotency_key TEXT NOT NULL`
- `reference_id TEXT`
- `points INTEGER NOT NULL CHECK (points > 0)`
- `description TEXT`
- `created_at TEXT NOT NULL`
- `UNIQUE(user_id, idempotency_key)`

Não armazenar débitos para penalizar falhas. Correções não removem eventos já concedidos.

### achievements
- `id INTEGER PRIMARY KEY`
- `code TEXT NOT NULL UNIQUE`
- `name TEXT NOT NULL`
- `description TEXT`
- `icon TEXT`
- `criteria_json TEXT NOT NULL`
- `active INTEGER NOT NULL DEFAULT 1`

Conquistas iniciais seedadas: `first_habit_done`, `first_complete_day` e
`first_week_complete`.

### user_achievements
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL REFERENCES users(id)`
- `achievement_id INTEGER NOT NULL REFERENCES achievements(id)`
- `unlocked_at TEXT NOT NULL`
- `UNIQUE(user_id, achievement_id)`

### notification_settings
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL UNIQUE REFERENCES users(id)`
- `primary_enabled INTEGER NOT NULL DEFAULT 1`
- `primary_time TEXT NOT NULL DEFAULT '08:00'`
- `secondary_enabled INTEGER NOT NULL DEFAULT 1`
- `secondary_time TEXT NOT NULL DEFAULT '20:00'`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`
- Horários restritos a `08:00`, `14:00`, `20:00` e `22:00` por triggers
  (`0010_restrict_notification_times.sql`).
- Índices `idx_notification_settings_primary_time` e
  `idx_notification_settings_secondary_time` para a seleção do slot atual.
- Os padrões gravados pelo backend são principal `20:00` e secundária `08:00`;
  o `DEFAULT` da tabela permanece o valor histórico e é normalizado pela
  migration `0010` quando o horário salvo não pertence ao conjunto permitido.

### notification_history
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL REFERENCES users(id)`
- `notification_type TEXT NOT NULL CHECK (notification_type IN ('PRIMARY','SECONDARY'))`
- `notification_date TEXT NOT NULL`
- `status TEXT NOT NULL CHECK (status IN ('PENDING','SENT','FAILED','SKIPPED'))`
- `sent_at TEXT`
- `error_message TEXT`
- `UNIQUE(user_id, notification_type, notification_date)`

### goals
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL REFERENCES users(id)`
- `habit_id INTEGER REFERENCES habits(id)`
- `title TEXT NOT NULL`
- `goal_type TEXT NOT NULL CHECK (goal_type IN ('HABIT','WEEKLY','MONTHLY'))`
- `target_value INTEGER NOT NULL CHECK (target_value > 0)`
- `metric TEXT NOT NULL CHECK (metric IN ('COMPLETIONS','COMPLETE_DAYS','PERCENTAGE'))`
- `period_start TEXT NOT NULL`
- `period_end TEXT NOT NULL`
- `active INTEGER NOT NULL DEFAULT 1`
- `created_at TEXT NOT NULL`

### user_settings
- `id INTEGER PRIMARY KEY`
- `user_id INTEGER NOT NULL UNIQUE REFERENCES users(id)`
- `preferences_json TEXT NOT NULL DEFAULT '{}'`
- `created_at TEXT NOT NULL`
- `updated_at TEXT NOT NULL`

## Índices

Criar índices em:
- `telegram_updates(status)`
- `telegram_updates(processing_started_at)`
- `auth_sessions(user_id)`
- `auth_sessions(expires_at)`
- `habits(user_id, active)`
- `habit_schedule(habit_id)`
- `habit_frequency_history(habit_id, valid_from)`
- `habit_library(category_id, sort_order)`
- `habit_logs(user_id, log_date)`
- `habit_logs(habit_id, log_date)`
- `points_history(user_id, created_at)`
- `user_achievements(user_id, unlocked_at)`
- `notification_history(user_id, notification_date)`
- `goals(user_id, active, period_start, period_end)`

## Regras importantes

1. Não permitir log para data em que o hábito não estava vigente ou não era aplicável.
2. Validar propriedade do hábito no backend.
3. `habit_logs` não pode duplicar o mesmo hábito na mesma data.
4. `points_history` é append-only no fluxo normal.
5. Não apagar logs ao arquivar hábitos.
6. A biblioteca inicial deve ser inserida por seed.
7. Toda mudança estrutural deve gerar migration SQL versionada.
8. Criar testes de migration e integridade.
