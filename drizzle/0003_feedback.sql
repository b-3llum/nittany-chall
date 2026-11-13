CREATE TABLE `feedback` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(64),
	`anon_id` varchar(64),
	`session_id` varchar(64),
	`useful` int NOT NULL,
	`gap_right` enum('yes','partly','no') NOT NULL,
	`recommend` int NOT NULL,
	`best` varchar(32),
	`comment` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `feedback_id` PRIMARY KEY(`id`),
	CONSTRAINT `fb_session_idx` UNIQUE(`session_id`,`user_id`,`anon_id`)
);
--> statement-breakpoint
ALTER TABLE `feedback` ADD CONSTRAINT `feedback_session_id_interview_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `interview_sessions`(`id`) ON DELETE cascade ON UPDATE no action;