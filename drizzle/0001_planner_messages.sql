CREATE TABLE `messages` (
	`id` varchar(64) NOT NULL,
	`request_id` varchar(64) NOT NULL,
	`sender_id` varchar(64) NOT NULL,
	`body` text NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`read_at` timestamp(3),
	CONSTRAINT `messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plan_items` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`kind` enum('interview','drill','exercise','mentor','study') NOT NULL,
	`title` varchar(160) NOT NULL,
	`track_id` varchar(48),
	`gap_key` varchar(64),
	`starts_at` timestamp(3) NOT NULL,
	`duration_min` int NOT NULL DEFAULT 30,
	`done_at` timestamp(3),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `plan_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `messages` ADD CONSTRAINT `messages_request_id_connection_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `connection_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plan_items` ADD CONSTRAINT `plan_items_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `msg_req_idx` ON `messages` (`request_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `plan_user_idx` ON `plan_items` (`user_id`,`starts_at`);