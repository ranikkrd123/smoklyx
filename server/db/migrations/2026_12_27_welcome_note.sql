-- When the one-time welcome notification was created for an account.
ALTER TABLE `users` ADD COLUMN `welcome_notified_at` datetime DEFAULT NULL;
