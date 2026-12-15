# PRD — Habit App

**Versão:** 1.0  
**Status:** referência funcional do MVP  
**Fuso horário:** `America/Sao_Paulo`  
**Acesso:** exclusivamente Telegram

## 1. Objetivo

Oferecer uma ferramenta simples para cadastrar hábitos, registrar sua execução, acompanhar consistência e definir metas. Notificações e gamificação devem estimular a continuidade sem punir interrupções.

## 2. Público e acesso

Produto público e multiusuário. Cada usuário acessa apenas seus próprios dados por meio do Telegram Mini App.

## 3. Escopo do MVP

- Autenticação Telegram.
- Onboarding inicial.
- Cadastro manual e biblioteca categorizada.
- Frequências diária, dias específicos e N vezes por semana.
- Registro realizado/não realizado.
- Histórico com edição dos últimos sete dias, incluindo hoje.
- Calendário e progresso diário.
- Lembrete principal e segundo lembrete de pendências.
- Pontos, níveis, sequências, recordes e conquistas.
- Metas individuais, semanais e mensais.
- Indicadores e gráficos.
- Configurações dentro do Mini App.

Fora do MVP: rede social, ranking público, integrações externas de saúde, IA recomendadora, app nativo, monetização e painel administrativo externo.

## 4. Experiência

Navegação principal:
1. Hoje
2. Calendário
3. Evolução
4. Perfil

Primeiro acesso:
1. Usuário inicia o bot.
2. Bot apresenta botão de abertura.
3. Mini App abre e backend valida `initData`.
4. Aplicativo apresenta introdução breve.
5. Usuário seleciona ou cadastra hábitos.
6. Usuário configura notificações.
7. Usuário chega à tela Hoje.

## 5. Hábitos

Cada hábito possui nome, descrição opcional, ícone, categoria, frequência, data inicial e estado ativo/arquivado.

Frequências:
- `DAILY`: todos os dias.
- `WEEKDAYS`: dias selecionados da semana.
- `WEEKLY_TARGET`: quantidade de vezes por semana.

Semana começa na segunda-feira. Para `WEEKLY_TARGET`, o usuário distribui as realizações livremente ao longo da semana.

Arquivar não apaga registros. Mudanças de frequência valem a partir da data de vigência e não reescrevem o passado.

## 6. Estados diários

- `PENDING`: sem registro, dia ainda aberto.
- `DONE`: usuário registrou realização.
- `NOT_DONE`: usuário registrou que não realizou.
- `UNRECORDED_CLOSED`: dia encerrado sem registro.
- `NOT_APPLICABLE`: hábito não previsto naquela data.

A ausência de linha em `habit_logs` não deve ser confundida com `NOT_DONE`. O estado é derivado do registro, da programação e do encerramento do dia.

## 7. Edição retroativa

O dia atual e os seis dias anteriores podem ser alterados. Dias anteriores ficam bloqueados. A referência é a data local de São Paulo.

Alterações não podem duplicar pontos. O ledger de pontos é histórico e não deve sofrer débito por falhas posteriores.

## 8. Encerramento diário

O dia local é considerado encerrado após 23h59. O processamento deve ser recuperável e idempotente. Hábitos sem registro passam a ser apresentados como `UNRECORDED_CLOSED`, sem necessidade de criar registros artificiais para cada pendência.

## 9. Calendário e progresso

A faixa principal mostra sete dias: três anteriores, hoje e três posteriores. Selecionar uma data atualiza a lista de hábitos.

Progresso:
`hábitos realizados / hábitos previstos × 100`

Exibir também a contagem absoluta. Dias futuros não são falhas. Um dia completo exige que todos os hábitos previstos estejam realizados. Um dia incompleto possui pelo menos um hábito não realizado ou encerrado sem registro.

## 10. Notificações

Padrões:
- Principal: 20:00.
- Secundária: 08:00.
- Ambas configuráveis entre quatro horários fixos: `08:00`, `14:00`, `20:00` e
  `22:00`.
- Secundária pode ser desativada e só é enviada se houver hábitos pendentes.

Decisão de produto (14/12/2026): o usuário escolhe apenas entre horários
padronizados. Isso permite disparar o Cron apenas nas horas úteis dos lembretes
e eliminar a varredura diária de todos os usuários, reduzindo o processamento
do servidor.

O bot só envia mensagens privadas depois que o usuário iniciar a conversa. Evitar duplicidade por usuário, tipo e data local.

## 11. Gamificação

Pontuação inicial:
- Hábito realizado: +10.
- Todos os hábitos do dia realizados: +20.
- Sequência de 7 dias completos: +50.
- Sequência de 30 dias completos: +200.

Níveis:
- Iniciante: 0
- Consistente: 300
- Disciplinado: 800
- Determinado: 1.500
- Imparável: 3.000
- Mestre dos Hábitos: 5.000

Conquistas iniciais:
- Primeiro hábito realizado.
- Primeiro dia completo.
- Primeira semana completa.
- 7 dias consecutivos.
- 30 dias consecutivos.
- 100, 500 e 1.000 hábitos realizados.
- Retomada após inatividade.

Pontos nunca são removidos. Cada evento pontuável precisa de chave idempotente. Se uma correção retroativa alterar a elegibilidade, não retirar pontos históricos já concedidos. Evitar conceder novamente o mesmo evento.

Sequências são recalculadas a partir dos dias elegíveis. Dias sem hábitos previstos não interrompem sequência.

## 12. Metas

- Individual: associada a um hábito.
- Semanal: quantidade de realizações ou dias completos.
- Mensal: quantidade de realizações ou dias completos.

Exibir objetivo, progresso, percentual, período e status. Metas encerradas permanecem no histórico.

## 13. Indicadores

- Total de hábitos realizados.
- Dias completos.
- Consistência geral.
- Pontuação e nível.
- Sequência atual e recorde.
- Desempenho por hábito e categoria.
- Visões semanal, mensal e histórica.

## 14. Critérios de aceitação

O MVP só é aceito quando autenticação, isolamento de dados, CRUD de hábitos, frequência, registros, edição retroativa, calendário, notificações, gamificação, metas e indicadores estiverem implementados e testados. Rotinas devem ser idempotentes e falhas devem ser observáveis.
