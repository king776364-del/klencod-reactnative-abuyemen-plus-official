import { TRPCError } from "@trpc/server";
import { and, asc, count, desc, eq, gt, inArray, ne, or } from "drizzle-orm";
import { z } from "zod";
import { PHONE_REGEX, USERNAME_HELP, USERNAME_REGEX, normalizeUsername } from "../shared/validation";
import { conversations, directMessages, users } from "../drizzle/schema";
import { getSessionCookieName, getSessionCookieOptions } from "./_core/cookies";
import { allowAction } from "./_core/rateLimit";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { getDb } from "./db";

async function requireDb() {
  const db = await getDb();
  if (!db) {
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "قاعدة البيانات غير متاحة حاليًا" });
  }
  return db;
}

function errorCode(error: unknown): string | undefined {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code ?? e?.cause?.code;
}

function limit(userId: number, action: string, max: number, windowMs: number) {
  if (!allowAction(`${action}:${userId}`, max, windowMs)) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "محاولات كثيرة، انتظر قليلًا ثم أعد المحاولة" });
  }
}

const usernameInput = z
  .string()
  .transform(normalizeUsername)
  .refine((value) => USERNAME_REGEX.test(value), { message: USERNAME_HELP });

/** Public view of a person: never includes email, phone or login details. */
function publicUser(u: { id: number; name: string | null; username: string | null }) {
  return { id: u.id, name: u.name ?? u.username ?? "مستخدم", username: u.username };
}

/** Loads a conversation and proves the caller is one of its two participants. */
async function getMyConversation(userId: number, conversationId: number) {
  const db = await requireDb();
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.id, conversationId),
        or(eq(conversations.userLowId, userId), eq(conversations.userHighId, userId)),
      ),
    )
    .limit(1);
  if (!conversation) {
    throw new TRPCError({ code: "NOT_FOUND", message: "المحادثة غير موجودة" });
  }
  return conversation;
}

export const appRouter = router({
  system: systemRouter,

  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(getSessionCookieName(ctx.req), {
        ...cookieOptions,
        maxAge: -1,
      });
      return { success: true } as const;
    }),
  }),

  profile: router({
    /** Completes or edits the profile. The username is what other people search for. */
    update: protectedProcedure
      .input(
        z.object({
          name: z.string().trim().min(1, "اكتب اسمك").max(60),
          username: usernameInput,
          phone: z
            .string()
            .trim()
            .max(24)
            .refine((v) => PHONE_REGEX.test(v), { message: "صيغة رقم الهاتف غير صحيحة" })
            .optional(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const db = await requireDb();
        const [taken] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.username, input.username), ne(users.id, ctx.user.id)))
          .limit(1);
        if (taken) {
          throw new TRPCError({ code: "CONFLICT", message: "اسم المستخدم محجوز، اختر اسمًا آخر" });
        }
        try {
          await db
            .update(users)
            .set({ name: input.name, username: input.username, phone: input.phone ? input.phone : null })
            .where(eq(users.id, ctx.user.id));
        } catch (error) {
          if (errorCode(error) === "ER_DUP_ENTRY") {
            throw new TRPCError({ code: "CONFLICT", message: "اسم المستخدم محجوز، اختر اسمًا آخر" });
          }
          throw error;
        }
        return { success: true } as const;
      }),

    /** Permanently deletes the account and everything it owns (required by app stores). */
    deleteAccount: protectedProcedure
      .input(z.object({ confirm: z.literal("DELETE") }))
      .mutation(async ({ ctx }) => {
        const db = await requireDb();
        await db.delete(users).where(eq(users.id, ctx.user.id));
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.clearCookie(getSessionCookieName(ctx.req), { ...cookieOptions, maxAge: -1 });
        return { success: true } as const;
      }),
  }),

  people: router({
    /** Exact username lookup only: there is no browsing or partial search, so the user list cannot be scraped. */
    find: protectedProcedure.input(z.object({ username: usernameInput })).mutation(async ({ ctx, input }) => {
      limit(ctx.user.id, "find", 20, 60_000);
      const db = await requireDb();
      const [found] = await db
        .select({ id: users.id, name: users.name, username: users.username })
        .from(users)
        .where(eq(users.username, input.username))
        .limit(1);
      if (!found) return null;
      return { ...publicUser(found), isSelf: found.id === ctx.user.id };
    }),
  }),

  conversations: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = await requireDb();
      const me = ctx.user.id;
      const rows = await db
        .select()
        .from(conversations)
        .where(or(eq(conversations.userLowId, me), eq(conversations.userHighId, me)))
        .orderBy(desc(conversations.updatedAt))
        .limit(100);
      if (rows.length === 0) return [];

      const otherIds = rows.map((r) => (r.userLowId === me ? r.userHighId : r.userLowId));
      const others = await db
        .select({ id: users.id, name: users.name, username: users.username })
        .from(users)
        .where(inArray(users.id, otherIds));
      const byId = new Map(others.map((u) => [u.id, u]));

      return Promise.all(
        rows.map(async (row) => {
          const otherId = row.userLowId === me ? row.userHighId : row.userLowId;
          const readId = row.userLowId === me ? row.lowReadMessageId : row.highReadMessageId;
          const [unread] = await db
            .select({ total: count() })
            .from(directMessages)
            .where(
              and(
                eq(directMessages.conversationId, row.id),
                gt(directMessages.id, readId),
                ne(directMessages.senderId, me),
              ),
            );
          const other = byId.get(otherId);
          return {
            id: row.id,
            other: other ? publicUser(other) : { id: otherId, name: "مستخدم", username: null },
            lastMessage: row.lastMessage,
            updatedAt: row.updatedAt,
            unread: Number(unread?.total ?? 0),
          };
        }),
      );
    }),

    /** Opens the conversation with another real account, creating it the first time. */
    open: protectedProcedure.input(z.object({ userId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const me = ctx.user.id;
      if (input.userId === me) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكنك بدء محادثة مع نفسك" });
      }
      limit(me, "open", 30, 60_000);
      const db = await requireDb();
      const [target] = await db
        .select({ id: users.id, name: users.name, username: users.username })
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);
      if (!target || !target.username) {
        throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
      }
      const low = Math.min(me, target.id);
      const high = Math.max(me, target.id);
      const find = () =>
        db
          .select({ id: conversations.id })
          .from(conversations)
          .where(and(eq(conversations.userLowId, low), eq(conversations.userHighId, high)))
          .limit(1);

      let [existing] = await find();
      if (!existing) {
        try {
          await db.insert(conversations).values({ userLowId: low, userHighId: high });
        } catch (error) {
          if (errorCode(error) !== "ER_DUP_ENTRY") throw error;
        }
        [existing] = await find();
      }
      if (!existing) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "تعذر إنشاء المحادثة" });
      }
      return { conversationId: existing.id, other: publicUser(target) };
    }),
  }),

  messages: router({
    /** Without `afterId`: the latest 50 messages. With it: only newer ones (used for polling). */
    list: protectedProcedure
      .input(z.object({ conversationId: z.number().int().positive(), afterId: z.number().int().nonnegative().optional() }))
      .query(async ({ ctx, input }) => {
        await getMyConversation(ctx.user.id, input.conversationId);
        const db = await requireDb();
        if (input.afterId !== undefined) {
          return db
            .select()
            .from(directMessages)
            .where(and(eq(directMessages.conversationId, input.conversationId), gt(directMessages.id, input.afterId)))
            .orderBy(asc(directMessages.id))
            .limit(200);
        }
        const latest = await db
          .select()
          .from(directMessages)
          .where(eq(directMessages.conversationId, input.conversationId))
          .orderBy(desc(directMessages.id))
          .limit(50);
        return latest.reverse();
      }),

    send: protectedProcedure
      .input(z.object({ conversationId: z.number().int().positive(), body: z.string().trim().min(1).max(4000) }))
      .mutation(async ({ ctx, input }) => {
        limit(ctx.user.id, "send", 60, 60_000);
        const conversation = await getMyConversation(ctx.user.id, input.conversationId);
        const db = await requireDb();
        const result = await db.insert(directMessages).values({
          conversationId: conversation.id,
          senderId: ctx.user.id,
          body: input.body,
        });
        const messageId = Number(result[0].insertId);
        await db
          .update(conversations)
          .set({ lastMessage: input.body.slice(0, 200), updatedAt: new Date() })
          .where(eq(conversations.id, conversation.id));
        const [message] = await db.select().from(directMessages).where(eq(directMessages.id, messageId)).limit(1);
        if (!message) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "تعذر حفظ الرسالة" });
        }
        return message;
      }),

    markRead: protectedProcedure
      .input(z.object({ conversationId: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const conversation = await getMyConversation(ctx.user.id, input.conversationId);
        const db = await requireDb();
        const [latest] = await db
          .select({ id: directMessages.id })
          .from(directMessages)
          .where(eq(directMessages.conversationId, conversation.id))
          .orderBy(desc(directMessages.id))
          .limit(1);
        if (!latest) return { success: true } as const;
        const isLow = conversation.userLowId === ctx.user.id;
        await db
          .update(conversations)
          .set(isLow ? { lowReadMessageId: latest.id } : { highReadMessageId: latest.id })
          .where(eq(conversations.id, conversation.id));
        return { success: true } as const;
      }),
  }),
});

export type AppRouter = typeof appRouter;
