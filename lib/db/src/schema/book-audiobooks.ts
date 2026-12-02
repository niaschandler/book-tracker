import { bigint, boolean, integer, numeric, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { booksTable } from "./books";

export const bookAudiobooksTable = pgTable("book_audiobooks", {
  id: serial("id").primaryKey(),
  bookId: integer("book_id").notNull().unique().references(() => booksTable.id, { onDelete: "cascade" }),
  found: boolean("found").notNull(),
  appleCollectionId: bigint("apple_collection_id", { mode: "number" }),
  title: text("title"),
  storeUrl: text("store_url"),
  price: numeric("price", { precision: 8, scale: 2 }),
  currency: text("currency"),
  previewUrl: text("preview_url"),
  checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertBookAudiobookSchema = createInsertSchema(bookAudiobooksTable).omit({ id: true, checkedAt: true });
export type InsertBookAudiobook = typeof bookAudiobooksTable.$inferInsert;
export type BookAudiobook = typeof bookAudiobooksTable.$inferSelect;
