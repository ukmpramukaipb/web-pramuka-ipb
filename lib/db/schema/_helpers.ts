import { timestamp, uuid } from "drizzle-orm/pg-core";

/** timestamptz dengan mode Date. */
export const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/** Primary key uuid acak. */
export const pk = () => uuid("id").primaryKey().defaultRandom();

/** Kolom created_at standar. */
export const createdAt = () => tstz("created_at").notNull().defaultNow();
