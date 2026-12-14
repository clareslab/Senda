CREATE TABLE notification_settings (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  primary_enabled INTEGER NOT NULL DEFAULT 1 CHECK (primary_enabled IN (0, 1)),
  primary_time TEXT NOT NULL DEFAULT '08:00',
  secondary_enabled INTEGER NOT NULL DEFAULT 1 CHECK (secondary_enabled IN (0, 1)),
  secondary_time TEXT NOT NULL DEFAULT '20:00',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (primary_time GLOB '[0-2][0-9]:[0-5][0-9]'),
  CHECK (secondary_time GLOB '[0-2][0-9]:[0-5][0-9]')
);

CREATE TABLE notification_history (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('PRIMARY', 'SECONDARY')),
  notification_date TEXT NOT NULL CHECK (notification_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'SENT', 'FAILED', 'SKIPPED')),
  sent_at TEXT,
  error_message TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, notification_type, notification_date)
);

CREATE INDEX notification_history_user_date ON notification_history(user_id, notification_date);

CREATE INDEX notification_history_status ON notification_history(status);
