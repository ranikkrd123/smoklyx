-- Profile picture from Google sign-in.
--
-- The API applies this change by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to change tables.
-- In that case run it once in phpMyAdmin. It fails harmlessly with "Duplicate column"
-- if it has already been applied. No existing row is changed.

ALTER TABLE `users` ADD COLUMN `avatar_url` varchar(512) DEFAULT NULL;
