CREATE TABLE `resumes` (
	`user_id` varchar(64) NOT NULL,
	`file_name` varchar(200),
	`text` text NOT NULL,
	`parsed` json NOT NULL,
	`review` json NOT NULL,
	`questions` json NOT NULL,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `resumes_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
ALTER TABLE `resumes` ADD CONSTRAINT `resumes_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;