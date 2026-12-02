import { sql } from "drizzle-orm";
import { check, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const authorBiosTable = pgTable("author_bios", {
  id: serial("id").primaryKey(),
  authorKey: text("author_key").notNull().unique(),
  summary: text("summary"),
  wikiUrl: text("wiki_url"),
  status: text("status", { enum: ["found", "not_found"] }).notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("author_bios_status_valid", sql`${table.status} IN ('found', 'not_found')`),
]);

export const insertAuthorBioSchema = createInsertSchema(authorBiosTable).omit({ id: true });
export type AuthorBio = typeof authorBiosTable.$inferSelect;
export type InsertAuthorBio = typeof authorBiosTable.$inferInsert;
