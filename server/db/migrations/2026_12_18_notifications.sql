-- Notifications, push delivery logs and offline-safe cigarette logs.
--
-- The API applies these changes by itself when it starts (server/src/migrate.js),
-- so you only need this file if your database user is not allowed to change tables.
-- In that case run it once in phpMyAdmin. The ALTER statements fail harmlessly
-- with "Duplicate column" if they have already been applied.

CREATE TABLE IF NOT EXISTS `notification_preferences` (
  `user_id` bigint(20) unsigned NOT NULL,
  `notification_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `daily_limit_alerts` tinyint(1) NOT NULL DEFAULT 1,
  `target_gap_alerts` tinyint(1) NOT NULL DEFAULT 1,
  `morning_reminder` tinyint(1) NOT NULL DEFAULT 1,
  `afternoon_reminder` tinyint(1) NOT NULL DEFAULT 0,
  `evening_reminder` tinyint(1) NOT NULL DEFAULT 1,
  `quit_reminders` tinyint(1) NOT NULL DEFAULT 1,
  `weekly_report` tinyint(1) NOT NULL DEFAULT 1,
  `morning_time` char(5) NOT NULL DEFAULT '08:00',
  `afternoon_time` char(5) NOT NULL DEFAULT '14:00',
  `evening_time` char(5) NOT NULL DEFAULT '20:30',
  `quit_goal_time` char(5) NOT NULL DEFAULT '11:00',
  `quiet_hours_enabled` tinyint(1) NOT NULL DEFAULT 1,
  `quiet_hours_start` char(5) NOT NULL DEFAULT '22:00',
  `quiet_hours_end` char(5) NOT NULL DEFAULT '07:00',
  `timezone` varchar(64) NOT NULL DEFAULT 'UTC',
  `timezone_auto` tinyint(1) NOT NULL DEFAULT 1,
  `sound` varchar(16) NOT NULL DEFAULT 'default',
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `notification_preferences_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `title` varchar(160) NOT NULL,
  `message` varchar(600) NOT NULL,
  `type` varchar(48) NOT NULL,
  `category` varchar(24) NOT NULL,
  `url` varchar(255) DEFAULT NULL,
  `dedupe_key` varchar(120) DEFAULT NULL,
  `push_state` varchar(16) NOT NULL DEFAULT 'none',
  `read_at` datetime DEFAULT NULL,
  `sent_at` datetime DEFAULT NULL,
  `deleted_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `notifications_user_dedupe_unique` (`user_id`,`dedupe_key`),
  KEY `notifications_user_list_index` (`user_id`,`deleted_at`,`id`),
  KEY `notifications_user_unread_index` (`user_id`,`deleted_at`,`read_at`),
  KEY `notifications_created_at_index` (`created_at`),
  CONSTRAINT `notifications_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `push_deliveries` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `notification_id` bigint(20) unsigned NOT NULL,
  `user_id` bigint(20) unsigned NOT NULL,
  `subscription_id` bigint(20) unsigned DEFAULT NULL,
  `status` varchar(16) NOT NULL DEFAULT 'pending',
  `attempts` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `status_code` smallint(5) unsigned DEFAULT NULL,
  `error` varchar(255) DEFAULT NULL,
  `next_attempt_at` datetime DEFAULT NULL,
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `push_deliveries_retry_index` (`status`,`next_attempt_at`),
  KEY `push_deliveries_notification_index` (`notification_id`),
  KEY `push_deliveries_user_created_index` (`user_id`,`created_at`),
  CONSTRAINT `push_deliveries_notification_id_foreign` FOREIGN KEY (`notification_id`) REFERENCES `notifications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `push_deliveries_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- push_subscriptions already exists. Its `public_key` column holds the p256dh key and `auth_token` the auth secret.
-- Databases set up before push existed have no table for devices at all.
CREATE TABLE IF NOT EXISTS `push_subscriptions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `endpoint` text NOT NULL,
  `endpoint_hash` varchar(64) NOT NULL,
  `public_key` varchar(255) NOT NULL,
  `auth_token` varchar(255) NOT NULL,
  `content_encoding` varchar(32) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `push_sub_user_endpoint_hash_unique` (`user_id`,`endpoint_hash`),
  CONSTRAINT `push_subscriptions_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `push_subscriptions` ADD COLUMN `device_name` varchar(120) DEFAULT NULL;
ALTER TABLE `push_subscriptions` ADD COLUMN `last_success_at` datetime DEFAULT NULL;
ALTER TABLE `push_subscriptions` ADD COLUMN `failure_count` smallint(5) unsigned NOT NULL DEFAULT 0;
ALTER TABLE `push_subscriptions` ADD KEY `push_subscriptions_endpoint_hash_index` (`endpoint_hash`);

-- One id per tap, made on the device, so a log that is sent twice is only counted once.
ALTER TABLE `cigarette_events` ADD COLUMN `client_uuid` varchar(64) DEFAULT NULL;
ALTER TABLE `cigarette_events` ADD UNIQUE KEY `cigarette_events_user_client_uuid_unique` (`user_id`,`client_uuid`);
