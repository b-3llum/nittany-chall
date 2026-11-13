CREATE TABLE `candidate_profiles` (
	`owner` varchar(80) NOT NULL,
	`user_id` varchar(64),
	`profile` json NOT NULL,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `candidate_profiles_owner` PRIMARY KEY(`owner`)
);
--> statement-breakpoint
ALTER TABLE `candidate_profiles` ADD CONSTRAINT `candidate_profiles_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;