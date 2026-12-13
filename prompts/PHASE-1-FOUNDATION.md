# Prompt — Antigravity | Fase 1: Fundação

Você é o engenheiro responsável por implementar a Fase 1 do projeto Habit App.

## Contexto obrigatório

Leia antes de alterar qualquer arquivo:
- `README.md`
- `docs/PRD.md`
- `docs/ARCHITECTURE.md`
- `docs/DATABASE.md`
- `docs/API.md`
- `docs/DEVELOPMENT.md`

O produto é um Telegram Mini App público e multiusuário. Stack obrigatória: React, TypeScript, Vite, Tailwind CSS, Cloudflare Workers e Cloudflare D1. Não utilizar Supabase ou Firebase.

## Objetivo desta fase

Criar uma fundação executável e implantável. Não implementar ainda CRUD de hábitos, gamificação, metas, gráficos ou notificações agendadas.

## Escopo

1. Inspecionar o ambiente e o repositório.
2. Propor uma estrutura simples e sustentável.
3. Criar frontend React + TypeScript + Vite.
4. Configurar Tailwind.
5. Configurar Cloudflare Worker e Wrangler.
6. Configurar binding D1.
7. Criar migration inicial para `users`.
8. Criar endpoint de saúde.
9. Implementar middleware de validação de Telegram `initData`.
10. Implementar `GET /api/v1/me`.
11. Criar tela inicial mínima do Mini App com estado de carregamento, erro e usuário autenticado.
12. Configurar o bot com `/start` e botão de abertura do Mini App, usando configuração segura.
13. Criar `.env.example` sem valores secretos e revisar `.gitignore`.
14. Documentar execução local e deploy de desenvolvimento.

## Segurança obrigatória

- Validar a assinatura HMAC de `initData` no Worker conforme a documentação oficial do Telegram Web Apps.
- Validar `auth_date` e rejeitar dados expirados conforme uma janela de validade definida e documentada.
- Não confiar em `user_id` ou `telegram_id` enviado pelo frontend.
- Não expor `TELEGRAM_BOT_TOKEN` ao browser.
- Não registrar `initData` completo em logs.
- Restringir CORS à origem necessária.
- Garantir que `GET /api/v1/me` retorna apenas o usuário autenticado.
- Não criar endpoint público que permita consultar usuários por Telegram ID.

## D1

Nesta fase, criar apenas a migration necessária para `users`, com:
- id;
- telegram_id único;
- first_name;
- username;
- timezone com padrão `America/Sao_Paulo`;
- onboarding_completed;
- created_at;
- updated_at.

Preparar migrations futuras sem antecipar as demais tabelas.

## Restrições

- Não implementar funcionalidades fora do escopo.
- Não inventar credenciais, IDs de bot ou URLs.
- Se faltar um segredo ou configuração externa, criar instruções claras e parar apenas na etapa que depende desse valor.
- Não fazer deploy em produção.
- Não afirmar que autenticação funciona sem testes.
- Consultar documentação oficial atual quando houver dúvida sobre API ou configuração do Cloudflare/Telegram.
- Evitar abstrações prematuras e dependências desnecessárias.

## Testes de aceitação

1. Build do frontend aprovado.
2. Worker inicia localmente.
3. D1 local executa migration.
4. Endpoint de saúde responde.
5. `initData` inválido é rejeitado.
6. `initData` válido de teste é aceito.
7. `GET /api/v1/me` retorna somente o usuário autenticado.
8. Dois usuários de teste recebem identidades distintas.
9. Nenhum token aparece no bundle do frontend ou no Git.
10. Instruções locais estão documentadas.

## Forma de trabalho

Primeiro, inspecione o repositório e apresente um plano curto com:
- estrutura proposta;
- dependências;
- arquivos que serão criados;
- riscos técnicos;
- informações externas que faltam.

Depois implemente em etapas. Execute testes após cada etapa relevante.

Ao terminar, apresente:
- o que foi implementado;
- arquivos criados/alterados;
- comandos executados;
- resultados dos testes;
- pendências externas;
- instruções exatas para eu executar a próxima ação.

Não avance para a Fase 2 sem minha autorização.
