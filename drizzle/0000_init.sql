CREATE TABLE `account` (
	`id` varchar(64) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`provider_id` varchar(64) NOT NULL,
	`user_id` varchar(64) NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` timestamp(3),
	`refresh_token_expires_at` timestamp(3),
	`scope` text,
	`password` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `account_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `attempts` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(64),
	`anon_id` varchar(64),
	`exercise_id` varchar(64) NOT NULL,
	`session_id` varchar(64),
	`answer` text NOT NULL,
	`score` int NOT NULL,
	`grade` json NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `attempts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `connection_requests` (
	`id` varchar(64) NOT NULL,
	`student_id` varchar(64) NOT NULL,
	`mentor_id` varchar(64) NOT NULL,
	`gap_key` varchar(64),
	`message` text NOT NULL,
	`status` enum('pending','accepted','declined','expired') NOT NULL DEFAULT 'pending',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`responded_at` timestamp(3),
	CONSTRAINT `connection_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `diagnoses` (
	`session_id` varchar(64) NOT NULL,
	`primary_gap` varchar(64) NOT NULL,
	`readiness` int NOT NULL,
	`summary` text NOT NULL,
	`strengths` json NOT NULL,
	`gap_scores` json NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `diagnoses_session_id` PRIMARY KEY(`session_id`)
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`anon_id` varchar(64),
	`user_id` varchar(64),
	`name` varchar(64) NOT NULL,
	`props` json,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` varchar(64) NOT NULL,
	`track_id` varchar(48) NOT NULL,
	`gap_key` varchar(64) NOT NULL,
	`title` varchar(200) NOT NULL,
	`body` json NOT NULL,
	`source` enum('curated','generated') NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `exercises_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `faculty_profiles` (
	`user_id` varchar(64) NOT NULL,
	`department` varchar(160) NOT NULL,
	`courses` json NOT NULL,
	CONSTRAINT `faculty_profiles_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `interview_sessions` (
	`id` varchar(64) NOT NULL,
	`user_id` varchar(64),
	`anon_id` varchar(64),
	`track_id` varchar(48) NOT NULL,
	`mode` enum('mini','full') NOT NULL,
	`status` enum('active','ended','diagnosed') NOT NULL DEFAULT 'active',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`ended_at` timestamp(3),
	CONSTRAINT `interview_sessions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `interview_turns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`session_id` varchar(64) NOT NULL,
	`idx` int NOT NULL,
	`speaker` enum('interviewer','candidate') NOT NULL,
	`text` text NOT NULL,
	`via_voice` boolean NOT NULL DEFAULT false,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `interview_turns_id` PRIMARY KEY(`id`),
	CONSTRAINT `turn_idx` UNIQUE(`session_id`,`idx`)
);
--> statement-breakpoint
CREATE TABLE `mentor_expertise` (
	`user_id` varchar(64) NOT NULL,
	`track_id` varchar(48) NOT NULL,
	`gap_key` varchar(64) NOT NULL,
	CONSTRAINT `mentor_expertise_user_id_track_id_gap_key_pk` PRIMARY KEY(`user_id`,`track_id`,`gap_key`)
);
--> statement-breakpoint
CREATE TABLE `mentor_profiles` (
	`user_id` varchar(64) NOT NULL,
	`title` varchar(120) NOT NULL,
	`company` varchar(120) NOT NULL,
	`kind` enum('alum','faculty','volunteer') NOT NULL,
	`monthly_cap` int NOT NULL DEFAULT 2,
	`approved_at` timestamp(3),
	`approved_by` varchar(64),
	`response_minutes_avg` int,
	`rating_sum` int NOT NULL DEFAULT 0,
	`rating_count` int NOT NULL DEFAULT 0,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `mentor_profiles_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `onboarding_state` (
	`anon_id` varchar(64) NOT NULL,
	`user_id` varchar(64),
	`answers` json NOT NULL,
	`completed_steps` json NOT NULL,
	`status` enum('in_progress','awaiting_auth','complete') NOT NULL DEFAULT 'in_progress',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `onboarding_state_anon_id` PRIMARY KEY(`anon_id`)
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` varchar(64) NOT NULL,
	`headline` varchar(160),
	`psu_program` varchar(160),
	`grad_year` int,
	`year` varchar(24),
	`linkedin_url` varchar(255),
	`bio` text,
	`visibility` enum('psu','private') NOT NULL DEFAULT 'psu',
	`conduct_accepted_at` timestamp(3),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `profiles_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `ratings` (
	`id` varchar(64) NOT NULL,
	`request_id` varchar(64) NOT NULL,
	`rater_id` varchar(64) NOT NULL,
	`stars` int NOT NULL,
	`comment` text,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `ratings_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reports` (
	`id` varchar(64) NOT NULL,
	`reporter_id` varchar(64) NOT NULL,
	`target_user_id` varchar(64) NOT NULL,
	`reason` text NOT NULL,
	`status` enum('open','resolved') NOT NULL DEFAULT 'open',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` varchar(64) NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`token` varchar(255) NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` varchar(64) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `session_id` PRIMARY KEY(`id`),
	CONSTRAINT `session_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `student_prefs` (
	`user_id` varchar(64) NOT NULL,
	`track_id` varchar(48),
	`goal` varchar(24),
	`timeline` varchar(24),
	`experience` varchar(24),
	`pledge` int,
	`reminders` enum('on','off','unasked') NOT NULL DEFAULT 'unasked',
	`faculty_share` boolean NOT NULL DEFAULT false,
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `student_prefs_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` varchar(64) NOT NULL,
	`name` varchar(120) NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`image` text,
	`role` enum('student','mentor','faculty','admin') NOT NULL DEFAULT 'student',
	`status` enum('active','pending','suspended') NOT NULL DEFAULT 'active',
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `user_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` varchar(64) NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` text NOT NULL,
	`expires_at` timestamp(3) NOT NULL,
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	`updated_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `verification_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `account` ADD CONSTRAINT `account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `attempts` ADD CONSTRAINT `attempts_exercise_id_exercises_id_fk` FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `connection_requests` ADD CONSTRAINT `connection_requests_student_id_user_id_fk` FOREIGN KEY (`student_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `connection_requests` ADD CONSTRAINT `connection_requests_mentor_id_user_id_fk` FOREIGN KEY (`mentor_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `diagnoses` ADD CONSTRAINT `diagnoses_session_id_interview_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `interview_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `faculty_profiles` ADD CONSTRAINT `faculty_profiles_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `interview_turns` ADD CONSTRAINT `interview_turns_session_id_interview_sessions_id_fk` FOREIGN KEY (`session_id`) REFERENCES `interview_sessions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mentor_expertise` ADD CONSTRAINT `mentor_expertise_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mentor_profiles` ADD CONSTRAINT `mentor_profiles_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ratings` ADD CONSTRAINT `ratings_request_id_connection_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `connection_requests`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `student_prefs` ADD CONSTRAINT `student_prefs_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `account_user_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE INDEX `attempt_user_idx` ON `attempts` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `cr_mentor_idx` ON `connection_requests` (`mentor_id`,`status`);--> statement-breakpoint
CREATE INDEX `cr_student_idx` ON `connection_requests` (`student_id`);--> statement-breakpoint
CREATE INDEX `ev_name_idx` ON `events` (`name`,`created_at`);--> statement-breakpoint
CREATE INDEX `ex_gap_idx` ON `exercises` (`track_id`,`gap_key`);--> statement-breakpoint
CREATE INDEX `is_user_idx` ON `interview_sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `is_anon_idx` ON `interview_sessions` (`anon_id`);--> statement-breakpoint
CREATE INDEX `expertise_gap_idx` ON `mentor_expertise` (`track_id`,`gap_key`);--> statement-breakpoint
CREATE INDEX `session_user_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);