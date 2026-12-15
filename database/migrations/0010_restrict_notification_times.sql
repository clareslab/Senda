UPDATE notification_settings
SET primary_time = '20:00', updated_at = datetime('now')
WHERE primary_time NOT IN ('08:00', '14:00', '20:00', '22:00');

UPDATE notification_settings
SET secondary_time = '08:00', updated_at = datetime('now')
WHERE secondary_time NOT IN ('08:00', '14:00', '20:00', '22:00');

CREATE INDEX IF NOT EXISTS idx_notification_settings_primary_time
  ON notification_settings(primary_time);

CREATE INDEX IF NOT EXISTS idx_notification_settings_secondary_time
  ON notification_settings(secondary_time);

CREATE TRIGGER notification_settings_validate_primary_time_insert
BEFORE INSERT ON notification_settings
WHEN NEW.primary_time NOT IN ('08:00', '14:00', '20:00', '22:00')
BEGIN
  SELECT RAISE(ABORT, 'invalid primary_time');
END;

CREATE TRIGGER notification_settings_validate_primary_time_update
BEFORE UPDATE OF primary_time ON notification_settings
WHEN NEW.primary_time NOT IN ('08:00', '14:00', '20:00', '22:00')
BEGIN
  SELECT RAISE(ABORT, 'invalid primary_time');
END;

CREATE TRIGGER notification_settings_validate_secondary_time_insert
BEFORE INSERT ON notification_settings
WHEN NEW.secondary_time NOT IN ('08:00', '14:00', '20:00', '22:00')
BEGIN
  SELECT RAISE(ABORT, 'invalid secondary_time');
END;

CREATE TRIGGER notification_settings_validate_secondary_time_update
BEFORE UPDATE OF secondary_time ON notification_settings
WHEN NEW.secondary_time NOT IN ('08:00', '14:00', '20:00', '22:00')
BEGIN
  SELECT RAISE(ABORT, 'invalid secondary_time');
END;
