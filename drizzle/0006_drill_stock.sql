ALTER TABLE `exercises` ADD `served_at` timestamp(3);--> statement-breakpoint
UPDATE `exercises` SET `served_at` = `created_at` WHERE `source` = 'generated';