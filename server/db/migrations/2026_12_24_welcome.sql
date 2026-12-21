-- Remembers that the welcome e-mail has gone out, so each person gets it exactly once.
--
-- The API applies this change by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to change tables.
-- In that case run it once in phpMyAdmin. It fails harmlessly with "Duplicate column"
-- if it has already been applied. No existing row is changed.

ALTER TABLE `users` ADD COLUMN `welcome_sent_at` datetime DEFAULT NULL;
