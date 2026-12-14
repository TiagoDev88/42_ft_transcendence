import * as z from "zod";
import type { FriendProfile } from "./friends.js";

const positiveIntegerQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().positive());

const limitQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().min(1).max(50));

/** Longest chat message, in characters. The form and the route share it (#60). */
export const MESSAGE_MAX = 500;

export const sendMessageSchema = z.strictObject({
  receiverId: z.uuid(),
  content: z.string().trim().min(1).max(MESSAGE_MAX),
});

export const messageUserIdSchema = z.uuid();

export const chatHistoryQuerySchema = z
  .strictObject({
    friendId: z.uuid(),
    limit: limitQuerySchema.optional(),
    cursor: positiveIntegerQuerySchema.optional(),
    since: z.iso.datetime().optional(),
  })
  .transform(({ friendId, limit, cursor, since }) => ({
    friendId,
    limit: limit ?? 20,
    cursor,
    since,
  }));

export type ChatMessage = {
  id: number;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: string;
};

export type ChatConversation = {
  friend: FriendProfile;
  lastMessage: ChatMessage;
  unreadCount: number;
};

export type ChatHistoryPage = {
  messages: ChatMessage[];
  nextCursor: number | null;
  hasMore: boolean;
};
