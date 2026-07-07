import { pgTable, serial, timestamp, index, pgPolicy, varchar, text, jsonb, integer, bigint } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const healthCheck = pgTable("health_check", {
	id: serial().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

export const tasks = pgTable("tasks", {
	id: varchar({ length: 36 }).default(sql`gen_random_uuid()`).primaryKey().notNull(),
	title: varchar({ length: 255 }).default('未命名任务').notNull(),
	mode: varchar({ length: 24 }).default('single_product_20').notNull(),
	status: varchar({ length: 16 }).default('running').notNull(),
	autopilotStage: varchar("autopilot_stage", { length: 24 }).default('idle').notNull(),
	autopilotPhase: varchar("autopilot_phase", { length: 24 }).default('idle').notNull(),
	autopilotMessage: text("autopilot_message"),
	productInfo: jsonb("product_info"),
	productSummary: text("product_summary"),
	productDocs: jsonb("product_docs"),
	productImages: jsonb("product_images"),
	topics: jsonb(),
	articles: jsonb(),
	completedArticles: integer("completed_articles").default(0).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	durationMs: bigint("duration_ms", { mode: "number" }).default(0).notNull(),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	finishedAt: timestamp("finished_at", { withTimezone: true, mode: 'string' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("tasks_created_at_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamptz_ops")),
	index("tasks_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops")),
	pgPolicy("tasks: public_full_access", { as: "permissive", for: "all", to: ["public"], using: sql`true`, withCheck: sql`true`  }),
]);
