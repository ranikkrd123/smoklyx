-- Craving SOS: one row for each time someone worked through a craving.
--
-- The API applies this change by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to create tables.
-- In that case run it once in phpMyAdmin.

CREATE TABLE IF NOT EXISTS `craving_sessions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `intensity_before` tinyint(3) unsigned NOT NULL,
  `intensity_after` tinyint(3) unsigned NOT NULL,
  `tools` varchar(64) NOT NULL DEFAULT '',
  `outcome` varchar(16) NOT NULL,
  `duration_seconds` smallint(5) unsigned NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `craving_sessions_user_created_index` (`user_id`,`created_at`),
  CONSTRAINT `craving_sessions_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
