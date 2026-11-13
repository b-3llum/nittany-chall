CREATE TABLE `share_cards` (
	`id` varchar(64) NOT NULL,
	`session_id` varchar(64) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`show_name` boolean NOT NULL DEFAULT true,
	`views` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `share_cards_id` PRIMARY KEY(`id`),
	CONSTRAINT `sc_session_idx` UNIQUE(`session_id`)
);
--> statement-breakpoint
ALTER TABLE `share_cards` ADD CONSTRAINT `share_cards_session_id_interview_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `interview_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `share_cards` ADD CONSTRAINT `share_cards_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;