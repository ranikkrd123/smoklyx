-- Smart reminders: a nudge shortly before the hours a person usually smokes most.
--
-- The API applies this change by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to change tables.
-- In that case run it once in phpMyAdmin. It fails harmlessly with "Duplicate column"
-- if it has already been applied.

ALTER TABLE `notification_preferences` ADD COLUMN `risk_alerts` tinyint(1) NOT NULL DEFAULT 1;
