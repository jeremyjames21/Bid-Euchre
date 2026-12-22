import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const roomsTable = pgTable(
  "rooms",
  {
    code: text("code").primaryKey(),
    state: jsonb("state").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("rooms_updated_at_idx").on(table.updatedAt)],
);
