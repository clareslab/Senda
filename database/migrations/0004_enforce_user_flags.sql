CREATE TABLE users_onboarding_guard (
  value INTEGER NOT NULL CHECK (value IN (0, 1))
);

INSERT INTO users_onboarding_guard (value)
SELECT onboarding_completed FROM users;

DROP TABLE users_onboarding_guard;

CREATE TRIGGER users_onboarding_completed_insert
BEFORE INSERT ON users
WHEN NEW.onboarding_completed NOT IN (0, 1)
BEGIN
  SELECT RAISE(ABORT, 'invalid onboarding_completed');
END;

CREATE TRIGGER users_onboarding_completed_update
BEFORE UPDATE OF onboarding_completed ON users
WHEN NEW.onboarding_completed NOT IN (0, 1)
BEGIN
  SELECT RAISE(ABORT, 'invalid onboarding_completed');
END;
