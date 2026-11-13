CREATE TABLE `job_targets` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`title` varchar(200) NOT NULL,
	`company` varchar(200) NOT NULL,
	`url` varchar(500),
	`posting` text NOT NULL,
	`analysis` json NOT NULL,
	`brief` json,
	`status` enum('researching','ready','failed') NOT NULL DEFAULT 'researching',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `job_targets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `job_targets` ADD CONSTRAINT `job_targets_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `jt_user_idx` ON `job_targets` (`user_id`);