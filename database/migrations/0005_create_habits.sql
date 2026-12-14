CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  icon TEXT,
  description TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

INSERT INTO categories (code, name, icon, description) VALUES
  ('saude', 'Saúde', '💊', 'Cuidados com corpo, sono e alimentação.'),
  ('exercicio', 'Exercício', '🏋️', 'Treinos, caminhadas e movimentação.'),
  ('mente', 'Mente', '🧠', 'Meditação, leitura e foco.'),
  ('aprendizado', 'Aprendizado', '📚', 'Estudos, cursos e prática.'),
  ('financas', 'Finanças', '💰', 'Organização financeira e metas.'),
  ('casa', 'Casa', '🏠', 'Tarefas domésticas e organização.'),
  ('social', 'Social', '🤝', 'Contatos, família e comunidade.'),
  ('outros', 'Outros', '✨', 'Hábitos sem categoria específica.');

CREATE TABLE habits (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER REFERENCES categories(id),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  description TEXT CHECK (description IS NULL OR length(description) <= 280),
  icon TEXT CHECK (icon IS NULL OR length(icon) <= 40),
  frequency_type TEXT NOT NULL CHECK (frequency_type IN ('DAILY', 'WEEKDAYS', 'WEEKLY_TARGET')),
  weekly_target INTEGER,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  start_date TEXT NOT NULL CHECK (start_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  end_date TEXT CHECK (end_date IS NULL OR end_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX habits_user_active ON habits(user_id, active);

CREATE TRIGGER habits_validate_frequency_insert
BEFORE INSERT ON habits
WHEN (NEW.frequency_type = 'WEEKLY_TARGET' AND (NEW.weekly_target IS NULL OR NEW.weekly_target < 1 OR NEW.weekly_target > 7))
  OR (NEW.frequency_type <> 'WEEKLY_TARGET' AND NEW.weekly_target IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'invalid frequency configuration');
END;

CREATE TRIGGER habits_validate_frequency_update
BEFORE UPDATE OF frequency_type, weekly_target ON habits
WHEN (NEW.frequency_type = 'WEEKLY_TARGET' AND (NEW.weekly_target IS NULL OR NEW.weekly_target < 1 OR NEW.weekly_target > 7))
  OR (NEW.frequency_type <> 'WEEKLY_TARGET' AND NEW.weekly_target IS NOT NULL)
BEGIN
  SELECT RAISE(ABORT, 'invalid frequency configuration');
END;

CREATE TABLE habit_schedule (
  id INTEGER PRIMARY KEY,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  UNIQUE(habit_id, weekday)
);

CREATE INDEX habit_schedule_habit ON habit_schedule(habit_id);

CREATE TABLE habit_frequency_history (
  id INTEGER PRIMARY KEY,
  habit_id INTEGER NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
  frequency_type TEXT NOT NULL CHECK (frequency_type IN ('DAILY', 'WEEKDAYS', 'WEEKLY_TARGET')),
  weekly_target INTEGER,
  weekdays TEXT NOT NULL DEFAULT '[]',
  valid_from TEXT NOT NULL CHECK (valid_from GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  valid_to TEXT CHECK (valid_to IS NULL OR valid_to GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  created_at TEXT NOT NULL,
  CHECK (valid_to IS NULL OR valid_to > valid_from)
);

CREATE INDEX habit_frequency_history_habit ON habit_frequency_history(habit_id, valid_from);

CREATE TABLE habit_library (
  id INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  description TEXT CHECK (description IS NULL OR length(description) <= 280),
  icon TEXT CHECK (icon IS NULL OR length(icon) <= 40),
  frequency_type TEXT NOT NULL CHECK (frequency_type IN ('DAILY', 'WEEKDAYS', 'WEEKLY_TARGET')),
  weekly_target INTEGER,
  weekdays TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE INDEX habit_library_category ON habit_library(category_id, sort_order);

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Beber 2 litros de água', 'Hidratação ao longo do dia.', '💧', 'DAILY', NULL, '[]', 1 FROM categories WHERE code = 'saude';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Dormir 8 horas', 'Manter uma rotina de sono consistente.', '🌙', 'DAILY', NULL, '[]', 2 FROM categories WHERE code = 'saude';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Caminhar 30 minutos', 'Caminhada em dias úteis.', '🚶', 'WEEKDAYS', NULL, '[1,2,3,4,5]', 3 FROM categories WHERE code = 'exercicio';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Treinar musculação', 'Treino em dias alternados.', '🏋️', 'WEEKDAYS', NULL, '[1,3,5]', 4 FROM categories WHERE code = 'exercicio';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Fazer cardio', 'Três sessões livres na semana.', '❤️', 'WEEKLY_TARGET', 3, '[]', 5 FROM categories WHERE code = 'exercicio';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Meditar 10 minutos', 'Momento de calma no início do dia.', '🧘', 'DAILY', NULL, '[]', 6 FROM categories WHERE code = 'mente';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Ler 20 minutos', 'Leitura de livro ou artigo.', '📖', 'DAILY', NULL, '[]', 7 FROM categories WHERE code = 'mente';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Estudar inglês', 'Prática diária de inglês.', '🗣️', 'DAILY', NULL, '[]', 8 FROM categories WHERE code = 'aprendizado';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Assistir aula', 'Estudo em dias alternados.', '🎓', 'WEEKDAYS', NULL, '[2,4]', 9 FROM categories WHERE code = 'aprendizado';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Registrar gastos', 'Anotar despesas do dia.', '💰', 'DAILY', NULL, '[]', 10 FROM categories WHERE code = 'financas';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Revisar orçamento', 'Uma revisão semanal do mês.', '🧮', 'WEEKLY_TARGET', 1, '[]', 11 FROM categories WHERE code = 'financas';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Lavar a louça', 'Manter a cozinha em dia.', '🍽️', 'DAILY', NULL, '[]', 12 FROM categories WHERE code = 'casa';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Limpar a casa', 'Uma limpeza completa por semana.', '🧹', 'WEEKLY_TARGET', 1, '[]', 13 FROM categories WHERE code = 'casa';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Falar com a família', 'Manter contato com quem importa.', '💬', 'DAILY', NULL, '[]', 14 FROM categories WHERE code = 'social';

INSERT INTO habit_library (category_id, name, description, icon, frequency_type, weekly_target, weekdays, sort_order)
SELECT id, 'Revisar metas', 'Conferir o progresso da semana.', '🎯', 'WEEKLY_TARGET', 1, '[]', 15 FROM categories WHERE code = 'outros';
