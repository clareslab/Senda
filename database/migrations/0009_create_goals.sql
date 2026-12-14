CREATE TABLE goals (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  habit_id INTEGER REFERENCES habits(id),
  title TEXT NOT NULL,
  goal_type TEXT NOT NULL CHECK (goal_type IN ('HABIT','WEEKLY','MONTHLY')),
  target_value INTEGER NOT NULL CHECK (target_value > 0),
  metric TEXT NOT NULL CHECK (metric IN ('COMPLETIONS','COMPLETE_DAYS','PERCENTAGE')),
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX goals_user_active ON goals(user_id, active, period_start);
