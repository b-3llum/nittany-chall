CREATE TABLE `notification_prefs` (
	`user_id` varchar(64) NOT NULL,
	`email_messages` boolean NOT NULL DEFAULT true,
	`email_requests` boolean NOT NULL DEFAULT true,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `notification_prefs_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `notification_prefs` ADD CONSTRAINT `notification_prefs_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;