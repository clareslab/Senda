CREATE TABLE habit_logs (
  id INTEGER PRIMARY KEY,
  habit_id INTEGER NOT NULL REFERENCES habits(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  log_date TEXT NOT NULL CHECK (log_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  status TEXT NOT NULL CHECK (status IN ('DONE', 'NOT_DONE')),
  source TEXT NOT NULL DEFAULT 'USER' CHECK (source IN ('USER')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(habit_id, log_date)
);

CREATE INDEX habit_logs_user_date ON habit_logs(user_id, log_date);

CREATE INDEX habit_logs_habit_date ON habit_logs(habit_id, log_date);
