-- Notifications by e-mail: which kinds each person wants.
--
-- The API applies these changes by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to change tables.
-- In that case run it once in phpMyAdmin. The statements fail harmlessly with
-- "Duplicate column" if they have already been applied.

ALTER TABLE `notification_preferences` ADD COLUMN `email_weekly_report` tinyint(1) NOT NULL DEFAULT 1;
ALTER TABLE `notification_preferences` ADD COLUMN `email_reminders` tinyint(1) NOT NULL DEFAULT 0;
ALTER TABLE `notification_preferences` ADD COLUMN `email_alerts` tinyint(1) NOT NULL DEFAULT 0;
