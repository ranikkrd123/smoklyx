-- Craving journal, other nicotine products and buddies.
--
-- The API applies these changes by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to change tables.
-- In that case run it once in phpMyAdmin. The ALTER statements fail harmlessly
-- with "Duplicate column" if they have already been applied.

ALTER TABLE `cigarette_events` ADD COLUMN `mood` varchar(16) DEFAULT NULL;
ALTER TABLE `cigarette_events` ADD COLUMN `note` varchar(280) DEFAULT NULL;

CREATE TABLE IF NOT EXISTS `nicotine_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `kind` varchar(16) NOT NULL,
  `logged_at` datetime NOT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `nicotine_logs_user_id_logged_at_index` (`user_id`,`logged_at`),
  CONSTRAINT `nicotine_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `buddy_invites` (
  `user_id` bigint(20) unsigned NOT NULL,
  `code` varchar(32) NOT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `buddy_invites_code_unique` (`code`),
  CONSTRAINT `buddy_invites_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `buddies` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `buddy_id` bigint(20) unsigned NOT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `buddies_user_buddy_unique` (`user_id`,`buddy_id`),
  KEY `buddies_buddy_id_index` (`buddy_id`),
  CONSTRAINT `buddies_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `buddies_buddy_id_foreign` FOREIGN KEY (`buddy_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
