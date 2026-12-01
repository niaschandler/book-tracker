import { pgTable, primaryKey, text, timestamp, integer } from "drizzle-orm/pg-core";
import { usersTable } from "./users";

/** Stores only the reader's saved Google Place ID, not Places response data. */
export const favoriteBookstoresTable = pgTable("favorite_bookstores", {
  userId: integer("user_id").notNull().references(() => usersTable.id, { onDelete: "cascade" }),
  placeId: text("place_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.placeId], name: "favorite_bookstores_user_place_pk" }),
]);
