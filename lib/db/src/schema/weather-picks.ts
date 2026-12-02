import { index, integer, pgTable, real, serial, text, timestamp } from "drizzle-orm/pg-core";
import { booksTable } from "./books";
import { usersTable } from "./users";

/** One weather-matched recommendation, saved with the weather at the moment it was made. */
export const weatherPicksTable = pgTable("weather_picks", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  bookId: integer("book_id").references(() => booksTable.id, { onDelete: "set null" }),
  city: text("city").notNull(),
  temperatureC: real("temperature_c").notNull(),
  weatherCode: integer("weather_code").notNull(),
  condition: text("condition").notNull(),
  mood: text("mood").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("weather_picks_user_idx").on(table.userId, table.createdAt)]);

export type WeatherPick = typeof weatherPicksTable.$inferSelect;
export type InsertWeatherPick = typeof weatherPicksTable.$inferInsert;
