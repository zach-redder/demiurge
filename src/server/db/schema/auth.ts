import { sql } from "drizzle-orm";
import { bigint, boolean, index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Better Auth's tables. No soft delete here: an ended session must really be gone.
const id = () => uuid().primaryKey().default(sql`uuid_generate_v4()`);
const time = () => timestamp({ withTimezone: true });
const stamps = () => ({ createdAt: time().notNull().defaultNow(), updatedAt: time().notNull().defaultNow() });

export const users = pgTable("users", {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique("idx_users_email_unique"),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  ...stamps(),
});

export const sessions = pgTable("sessions", {
  id: id(),
  userId: uuid().notNull(),
  token: text().notNull().unique("idx_sessions_token_unique"),
  expiresAt: time().notNull(),
  ipAddress: text(),
  userAgent: text(),
  ...stamps(),
}, (t) => [index("idx_sessions_user_id").on(t.userId)]);

export const accounts = pgTable("accounts", {
  id: id(),
  userId: uuid().notNull(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: time(),
  refreshTokenExpiresAt: time(),
  scope: text(),
  password: text(),
  ...stamps(),
}, (t) => [index("idx_accounts_user_id").on(t.userId)]);

export const verifications = pgTable("verifications", {
  id: id(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: time().notNull(),
  ...stamps(),
}, (t) => [index("idx_verifications_identifier").on(t.identifier)]);

export const rateLimits = pgTable("rate_limits", {
  id: id(),
  key: text().notNull().unique("idx_rate_limits_key_unique"),
  count: integer().notNull(),
  lastRequest: bigint({ mode: "number" }).notNull(),
});
