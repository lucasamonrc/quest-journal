CREATE TABLE `pages` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`start_date` text NOT NULL,
	`notes_md` text DEFAULT '' NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pages_owner_start_date` ON `pages` (`owner`,`start_date`);--> statement-breakpoint
CREATE TABLE `todos` (
	`id` text PRIMARY KEY NOT NULL,
	`page_id` text NOT NULL,
	`section` text NOT NULL,
	`text_md` text NOT NULL,
	`position` text NOT NULL,
	`completed_at` text,
	`carry_count` integer DEFAULT 0 NOT NULL,
	`carried_from_id` text,
	`moved_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`page_id`) REFERENCES `pages`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`carried_from_id`) REFERENCES `todos`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "todos_section" CHECK("todos"."section" IN ('priority', 'general'))
);
--> statement-breakpoint
CREATE INDEX `todos_page_section_position` ON `todos` (`page_id`,`section`,`position`);--> statement-breakpoint
CREATE INDEX `todos_carried_from` ON `todos` (`carried_from_id`);