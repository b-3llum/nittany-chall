CREATE TABLE `question_reviews` (
	`question_id` varchar(64) NOT NULL,
	`track_id` varchar(64) NOT NULL,
	`asked` int NOT NULL,
	`avg_score10` int NOT NULL,
	`verdict` enum('ok','revise') NOT NULL,
	`issues` json NOT NULL,
	`suggestion` json,
	`stats` json,
	`reviewed_at` timestamp(3) NOT NULL DEFAULT (now()),
	CONSTRAINT `question_reviews_question_id` PRIMARY KEY(`question_id`)
);
