import "server-only";
import type {
  ChatConversation,
  ChatHistoryPage,
  ChatMessage,
  FriendProfile,
} from "@juno/shared";
import { emitEvent } from "@/lib/realtime/emit-event";
import { notifyMessage, readConversationNotification } from "@/lib/notifications/triggers";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

const MESSAGE_SELECT = {
  id: true,
  senderId: true,
  receiverId: true,
  content: true,
  createdAt: true,
} as const;

const FRIEND_USER_SELECT = {
  id: true,
  username: true,
  name: true,
  image: true,
} as const;

type MessageRecord = {
  id: number;
  senderId: string;
  receiverId: string;
  content: string;
  createdAt: Date;
};

type FriendUserRecord = {
  id: string;
  username: string | null;
  name: string;
  image: string | null;
};

export class MessagesApiError extends Error {
  constructor(
    readonly status: 400 | 403 | 409,
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = "MessagesApiError";
  }
}

function toChatMessage(message: MessageRecord): ChatMessage {
  return {
    ...message,
    createdAt: message.createdAt.toISOString(),
  };
}

function toFriendProfile(user: FriendUserRecord): FriendProfile {
  return {
    id: user.id,
    username: user.username ?? user.name,
    name: user.name,
    image: user.image,
  };
}

function isSerializationConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2034"
  );
}

export async function sendMessage(
  senderId: string,
  receiverId: string,
  content: string,
): Promise<ChatMessage> {
  if (senderId === receiverId) {
    throw new MessagesApiError(400, "receiverId", "You cannot message yourself");
  }

  let savedMessage: MessageRecord | undefined;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      savedMessage = await prisma.$transaction(
        async (transaction) => {
          const friendship = await transaction.friendship.findFirst({
            where: {
              status: "accepted",
              OR: [
                { requesterId: senderId, addresseeId: receiverId },
                { requesterId: receiverId, addresseeId: senderId },
              ],
            },
            select: { id: true },
          });
          if (!friendship) {
            throw new MessagesApiError(403, "receiverId", "You can only message friends");
          }

          return transaction.message.create({
            data: { senderId, receiverId, content },
            select: MESSAGE_SELECT,
          });
        },
        { isolationLevel: "Serializable" },
      );
      break;
    } catch (error) {
      if (error instanceof MessagesApiError || !isSerializationConflict(error)) {
        throw error;
      }
      if (attempt === 2) {
        throw new MessagesApiError(409, "_", "Please retry sending the message");
      }
    }
  }

  if (!savedMessage) {
    throw new MessagesApiError(409, "_", "Please retry sending the message");
  }

  const message = toChatMessage(savedMessage);
  // Notification first (#142): a receiver who has the conversation open reads
  // it when chat:message arrives, which must come after the notification, or
  // the notification would stay unread for a message already seen.
  await notifyMessage(senderId, receiverId);
  await emitEvent("chat:message", message, [receiverId, senderId]);
  return message;
}

export async function getConversationHistory(
  userId: string,
  friendId: string,
  options: { limit: number; cursor?: number; since?: string },
): Promise<ChatHistoryPage> {
  if (userId === friendId) {
    throw new MessagesApiError(400, "friendId", "You cannot open a conversation with yourself");
  }

  const where: Prisma.MessageWhereInput = {
    OR: [
      { senderId: userId, receiverId: friendId },
      { senderId: friendId, receiverId: userId },
    ],
  };
  if (options.since) {
    where.createdAt = { gte: new Date(options.since) };
  }
  if (options.cursor !== undefined) {
    where.id = options.since ? { gt: options.cursor } : { lt: options.cursor };
  }

  const rows = await prisma.message.findMany({
    where,
    orderBy: { id: options.since ? "asc" : "desc" },
    take: options.limit + 1,
    select: MESSAGE_SELECT,
  });
  const hasMore = rows.length > options.limit;
  const page = rows.slice(0, options.limit);
  if (!options.since) {
    page.reverse();
  }

  const nextCursor = hasMore
    ? options.since
      ? page.at(-1)?.id ?? null
      : page[0]?.id ?? null
    : null;

  return {
    messages: page.map(toChatMessage),
    nextCursor,
    hasMore,
  };
}

export async function listConversations(userId: string): Promise<ChatConversation[]> {
  return prisma.$transaction(
    async (transaction) => {
      const [directions, unreadBySender] = await Promise.all([
        transaction.message.groupBy({
          by: ["senderId", "receiverId"],
          where: { OR: [{ senderId: userId }, { receiverId: userId }] },
          _max: { id: true },
        }),
        transaction.message.groupBy({
          by: ["senderId"],
          where: { receiverId: userId, readAt: null },
          _count: { _all: true },
        }),
      ]);

      const latestIdByFriend = new Map<string, number>();
      for (const direction of directions) {
        const friendId = direction.senderId === userId
          ? direction.receiverId
          : direction.senderId;
        const latestId = direction._max.id;
        if (latestId !== null) {
          latestIdByFriend.set(
            friendId,
            Math.max(latestId, latestIdByFriend.get(friendId) ?? 0),
          );
        }
      }

      const latestIds = [...latestIdByFriend.values()];
      if (latestIds.length === 0) {
        return [];
      }

      const latestMessages = await transaction.message.findMany({
        where: { id: { in: latestIds } },
        select: {
          ...MESSAGE_SELECT,
          sender: { select: FRIEND_USER_SELECT },
          receiver: { select: FRIEND_USER_SELECT },
        },
      });
      const unreadCounts = new Map(
        unreadBySender.map(({ senderId, _count }) => [senderId, _count._all]),
      );
      const latestMessageById = new Map(
        latestMessages.map((message) => [message.id, message]),
      );

      return [...latestIdByFriend.entries()]
        .flatMap(([friendId, messageId]) => {
          const message = latestMessageById.get(messageId);
          if (!message) {
            return [];
          }
          const friend = toFriendProfile(
            message.senderId === userId ? message.receiver : message.sender,
          );
          return [{
            friend,
            lastMessage: toChatMessage(message),
            unreadCount: unreadCounts.get(friendId) ?? 0,
          }];
        })
        .sort((left, right) => right.lastMessage.id - left.lastMessage.id);
    },
    { isolationLevel: "RepeatableRead" },
  );
}

export async function markConversationRead(
  userId: string,
  friendId: string,
): Promise<void> {
  if (userId === friendId) {
    throw new MessagesApiError(400, "friendId", "You cannot open a conversation with yourself");
  }

  await prisma.message.updateMany({
    where: { senderId: friendId, receiverId: userId, readAt: null },
    data: { readAt: new Date() },
  });
  // Opening the conversation also reads its notification (#142).
  await readConversationNotification(userId, friendId);
}
