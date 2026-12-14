CREATE TABLE points_history (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  event_type TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  reference_id TEXT,
  points INTEGER NOT NULL CHECK (points > 0),
  description TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, idempotency_key)
);

CREATE INDEX points_history_user_created ON points_history(user_id, created_at);

CREATE TABLE achievements (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT,
  criteria_json TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1))
);

CREATE TABLE user_achievements (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  achievement_id INTEGER NOT NULL REFERENCES achievements(id),
  unlocked_at TEXT NOT NULL,
  UNIQUE(user_id, achievement_id)
);

CREATE INDEX user_achievements_user ON user_achievements(user_id, unlocked_at);

INSERT INTO achievements (code, name, description, icon, criteria_json) VALUES
  ('first_habit_done', 'Primeiro passo', 'Você registrou a primeira realização.', '🌱', '{"type":"FIRST_HABIT_DONE"}'),
  ('first_complete_day', 'Dia completo', 'Você completou todos os hábitos de um dia.', '✅', '{"type":"FIRST_COMPLETE_DAY"}'),
  ('first_week_complete', 'Semana completa', 'Você manteve sete dias completos seguidos.', '🏅', '{"type":"FIRST_WEEK_COMPLETE"}');
