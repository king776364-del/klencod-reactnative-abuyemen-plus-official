import { int, index, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing authenticated accounts.
 * Relations below are scoped to this verified account id.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  /** Public handle used to find people. Lower-case letters, digits and underscore. */
  username: varchar("username", { length: 32 }).unique(),
  /** Optional, self-reported and NOT verified by SMS. Never used to find or identify users. */
  phone: varchar("phone", { length: 24 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/** Persistent private conversation metadata, owned by one authenticated account. */
export const chatThreads = mysqlTable(
  "chat_threads",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerId: int("ownerId").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    lastMessage: text("lastMessage"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("chat_threads_owner_updated_idx").on(table.ownerId, table.updatedAt)],
);

/** Persistent messages. Both thread and owner are checked on every operation. */
export const chatMessages = mysqlTable(
  "chat_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    threadId: int("threadId").notNull().references(() => chatThreads.id, { onDelete: "cascade" }),
    ownerId: int("ownerId").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    sender: mysqlEnum("sender", ["self", "contact"]).default("self").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("chat_messages_owner_thread_idx").on(table.ownerId, table.threadId, table.createdAt)],
);

export type ChatThread = typeof chatThreads.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;


/**
 * One-to-one conversation between two real accounts. The pair is stored ordered
 * (userLowId < userHighId) so a pair can only ever have one conversation.
 */
export const conversations = mysqlTable(
  "conversations",
  {
    id: int("id").autoincrement().primaryKey(),
    userLowId: int("userLowId").notNull().references(() => users.id, { onDelete: "cascade" }),
    userHighId: int("userHighId").notNull().references(() => users.id, { onDelete: "cascade" }),
    lastMessage: text("lastMessage"),
    /** Highest message id each participant has read; used to compute unread counts. */
    lowReadMessageId: int("lowReadMessageId").default(0).notNull(),
    highReadMessageId: int("highReadMessageId").default(0).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("conversations_pair_uidx").on(table.userLowId, table.userHighId),
    index("conversations_low_updated_idx").on(table.userLowId, table.updatedAt),
    index("conversations_high_updated_idx").on(table.userHighId, table.updatedAt),
  ],
);

/** Messages of a conversation. Access always requires being one of the two participants. */
export const directMessages = mysqlTable(
  "direct_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    conversationId: int("conversationId").notNull().references(() => conversations.id, { onDelete: "cascade" }),
    senderId: int("senderId").notNull().references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("direct_messages_conversation_idx").on(table.conversationId, table.id)],
);

export type Conversation = typeof conversations.$inferSelect;
export type DirectMessage = typeof directMessages.$inferSelect;
