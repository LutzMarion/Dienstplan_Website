import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const shifts = sqliteTable("shifts", {
 id: text("id").primaryKey(),
 owner: text("owner"),
 payload: text("payload").notNull(),
 rev: integer("rev").notNull()
});
export const profiles = sqliteTable("profiles", {
 userId: text("user_id").primaryKey(),
 team: text("team"),
 login: text("login").notNull().unique(),
 hash: text("hash").notNull(),
 salt: text("salt").notNull(),
 name: text("name").notNull(),
 normalized: text("normalized").notNull().unique()
});
export const sessions = sqliteTable("sessions", {
 token: text("token").primaryKey(),
 userId: text("user_id").notNull(),
 expires: integer("expires").notNull()
});
export const attempts = sqliteTable("attempts", {
 bucket: text("bucket").primaryKey(),
 count: integer("count").notNull(),
 expires: integer("expires").notNull()
});
export const administrator = sqliteTable("administrator", {
 id: integer("id").primaryKey(),
 userId: text("user_id").notNull()
});
