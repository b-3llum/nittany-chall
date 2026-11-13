CREATE TABLE `visits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`visitor` varchar(16),
	`anon_id` varchar(64),
	`user_id` varchar(64),
	`path` varchar(300) NOT NULL,
	`referrer` varchar(200),
	`utm` varchar(120),
	`ip_prefix` varchar(48),
	`country` varchar(2),
	`device` varchar(16),
	`browser` varchar(32),
	`os` varchar(32),
	`created_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `visits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `visit_time_idx` ON `visits` (`created_at`);--> statement-breakpoint
CREATE INDEX `visit_visitor_idx` ON `visits` (`visitor`,`created_at`);--> statement-breakpoint
CREATE INDEX `visit_anon_idx` ON `visits` (`anon_id`);