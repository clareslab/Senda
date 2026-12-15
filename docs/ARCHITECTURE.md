# Arquitetura técnica

## 1. Visão geral

Telegram Client → Telegram Bot → Telegram Mini App → Cloudflare Worker → Cloudflare D1.

O Worker serve a API e pode servir os assets estáticos do frontend pelo mecanismo de assets do Cloudflare. O Cron Trigger executa tarefas agendadas no Worker e usa a Telegram Bot API para enviar mensagens.

## 2. Componentes

### Frontend
- React + TypeScript + Vite.
- Tailwind CSS.
- Telegram Web Apps SDK.
- Recharts.
- Consome apenas `/api/v1`.
- Não calcula nem concede pontos como autoridade final.

### Worker
- API REST roteada com Hono.
- Middleware de sessão opaca e validação Telegram na troca de sessão.
- Serviços de domínio: usuários, hábitos, registros, gamificação, metas, analytics e notificações.
- Rotinas Cron.
- Acesso ao D1 pelo binding `DB`.

### D1
Banco relacional SQLite. Todas as tabelas de dados do usuário devem ter `user_id` ou vínculo verificável com uma entidade pertencente ao usuário.

### Bot
- Comando `/start` e `/start@<username-do-bot>`.
- Processa somente mensagens privadas.
- Botão para abrir o Mini App.
- Envio de lembretes.
- Não tentar iniciar conversa privada sem interação prévia do usuário.

## 3. Roteamento

O Worker usa Hono como roteador HTTP. As rotas são declaradas sob o prefixo
`/api/v1`; middlewares globais aplicam validação de origem, CORS, request ID e
observabilidade. Erros da aplicação usam o envelope JSON padronizado. A decisão
substitui o roteador manual da fundação e está coberta por testes de integração.

## 4. Autenticação Telegram e sessões

O frontend troca o `Telegram.WebApp.initData` por uma sessão própria em
`POST /api/v1/auth/session`. O valor bruto é enviado somente no cabeçalho
`X-Telegram-Init-Data` durante essa troca.

O Worker:
1. Extrai o `initData` bruto sem registrá-lo.
2. Valida a assinatura HMAC conforme o protocolo oficial Telegram Web Apps:
   `secret_key = HMAC-SHA256(chave: "WebAppData", dados: token do bot)` e
   `hash = HMAC-SHA256(chave: secret_key, dados: data-check-string)`, onde o
   *data-check-string* contém todos os campos recebidos, exceto `hash`,
   ordenados alfabeticamente e separados por `\n`. Inverter chave e dados
   produz hashes inválidos e rejeição com `INVALID_AUTH_DATA`.
3. Rejeita `auth_date` com mais de 3600 segundos.
4. Extrai o objeto `user` somente após a validação.
5. Resolve ou cria o usuário no banco.
6. Gera um token opaco aleatório de 32 bytes.
7. Persiste somente o hash SHA-256 do token, o usuário e os timestamps.
8. Devolve o token uma única vez, com validade de 30 minutos.

As rotas protegidas usam `Authorization: Bearer <session-token>`. O frontend
mantém o token somente em memória. Expiração, revogação e formato inválido
resultam em sessão inválida, sem expor detalhes sobre o token armazenado.

Não aceitar `telegram_id` ou `user_id` como identidade confiável vindo do corpo
ou query string. Nunca validar somente o objeto `user` decodificado sem
verificar a assinatura. Não persistir nem registrar `initData`.

## 5. Autorização e isolamento

Cada consulta deve incluir o usuário autenticado no filtro SQL. Para recursos por ID, verificar propriedade antes de ler ou alterar. Não confiar em IDs enviados pelo cliente.

Aplicar:
- Validação de schema em toda entrada.
- Queries parametrizadas.
- Limites de tamanho e paginação.
- Rate limiting nos endpoints sensíveis quando adequado.
- CORS restrito à origem publicada do Mini App, sem substituir autenticação.
- Segredos em Cloudflare Secrets, nunca em `.env` versionado.

## 6. Datas e horários

Persistir timestamps técnicos em UTC ISO 8601. Datas de negócio devem usar `YYYY-MM-DD` no fuso `America/Sao_Paulo`.

O MVP utiliza fuso fixo para todos os usuários. Não depender do fuso do navegador.

Cuidado com horário de verão e conversões: usar biblioteca ou APIs de data com suporte a IANA timezone. Cron deve consultar o horário local de cada usuário e não assumir que um único disparo UTC corresponde ao mesmo horário local em todas as datas.

No MVP, os lembretes usam quatro horários fixos (`08:00`, `14:00`, `20:00` e
`22:00` no fuso `America/Sao_Paulo`). O Cron é disparado nas horas UTC que
correspondem a esses horários (nas duas possibilidades de offset, `UTC-3` e
`UTC-2`) e a rotina sempre recalcula o horário local antes de agir: disparos
fora dos slots terminam sem consultar o banco.

## 7. Processamento agendado

Usar Cron Trigger para:
- Encontrar notificações elegíveis.
- Enviar lembretes.
- Encerrar dias.
- Reconciliar processamento pendente.

As rotinas devem ser paginadas, tolerar falhas parciais e usar registros de idempotência. Não manter uma única execução longa para todos os usuários.

## 8. Consistência

- Registro de hábito: upsert com unicidade `(habit_id, log_date)`.
- Webhook Telegram: reivindicação atômica de `update_id`, estados `PROCESSING`, `COMPLETED` e `FAILED`, com recuperação de falhas.
- Pontos: inserir evento com chave única de idempotência.
- Conquista: unicidade `(user_id, achievement_id)`.
- Notificação: unicidade `(user_id, notification_type, notification_date)`.
- Operações correlatas devem usar transações D1 quando suportadas pelo padrão de execução adotado.
- Em falha parcial, reconciliar a partir dos eventos persistidos.

## 9. Estrutura recomendada

```text
src/
  app/
  components/
  pages/
  hooks/
  services/
  types/
  styles/
worker/
  index.ts
  app.ts
  middleware/
  routes/
  services/
  jobs/
  telegram/
  lib/
database/
  migrations/
  seeds/
tests/
  unit/
  integration/
  node/
scripts/
docs/
```

## 10. Ambientes

Manter ambientes separados:
- Desenvolvimento local.
- Staging.
- Produção.

Cada ambiente deve ter D1 próprio e bot/token apropriado. Não testar rotinas de produção com dados reais sem autorização.

O ambiente é validado no runtime por `APP_ENV`, `APP_BASE_URL`,
`TELEGRAM_BOT_USERNAME`, `CORS_ALLOWED_ORIGINS` e pelos dois secrets. O
preflight de deploy repete as regras para a seção `[env.<ambiente>]` do
`wrangler.toml` e exige D1 real. Valores placeholder mantêm o deploy bloqueado.

### 10.1 Implementação da Fase 1

- O frontend (Vite, porta 5173) e o Worker (Wrangler, porta 8787) rodam separados em desenvolvimento; o Vite encaminha `/api` para o Worker.
- Em produção o Worker também serve os assets do frontend (`dist/`) pelo mecanismo de static assets, com `run_worker_first` para `/api/*`, mantendo API e interface na mesma origem.
- O bot é atendido pelo próprio Worker em `POST /api/v1/telegram/webhook`, protegido pelo segredo `X-Telegram-Bot-Api-Secret-Token` (`TELEGRAM_WEBHOOK_SECRET`).
- As variáveis públicas ficam em `wrangler.toml` (`[vars]`); os segredos ficam em `.dev.vars` (local) e em `wrangler secret` (remoto).
- A janela de validade do `auth_date` é fixa em 3600 segundos; a sessão do backend dura 30 minutos.
- `GET /api/v1/live` verifica somente o processo. `GET /api/v1/health` é readiness e valida ambiente, secrets e schema D1.
- O preflight de deploy bloqueia placeholders, URLs não públicas, secrets em `[vars]` e `database_id` inválido.
- Os assets e respostas da API recebem CSP e headers de segurança. O script oficial do Telegram não usa SRI porque sua URL oficial não é versionada; a CSP restringe a origem a `https://telegram.org`.

## 11. Observabilidade

Registrar logs estruturados com:
- request ID retornado em `X-Request-Id`;
- rota e método HTTP;
- nome da rotina;
- tipo de evento;
- duração em milissegundos;
- resultado;
- código e categoria do erro.

Campos com nomes sensíveis são omitidos. Não registrar tokens, `initData`
completo, stack traces ou conteúdo pessoal desnecessário.
