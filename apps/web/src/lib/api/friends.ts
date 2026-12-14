import "server-only";
import {
  type FriendProfile,
  type FriendRelationship,
  type FriendsResponse,
  type SendFriendRequestInput,
  FORM_ERROR_KEY,
} from "@juno/shared";
import { emitEvent } from "@/lib/realtime/emit-event";
import {
  clearFriendRequest,
  notifyFriendAccepted,
  notifyFriendRemoved,
  notifyFriendRequest,
} from "@/lib/notifications/triggers";
import { prisma } from "@/lib/prisma";

const FRIEND_USER_SELECT = {
  id: true,
  username: true,
  name: true,
  image: true,
} as const;

type FriendUser = {
  id: string;
  username: string | null;
  name: string;
  image: string | null;
};

export class FriendsApiError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = "FriendsApiError";
  }
}

function toFriendProfile(
  user: FriendUser,
  missingUsernameError = new FriendsApiError(
    409,
    FORM_ERROR_KEY,
    "Complete your profile before using friends",
  ),
): FriendProfile {
  if (!user.username) {
    throw missingUsernameError;
  }
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    image: user.image,
  };
}

export async function findFriendProfile(
  input: SendFriendRequestInput,
): Promise<FriendProfile | null> {
  const user =
    "username" in input
      ? await prisma.user.findUnique({
          where: { username: input.username },
          select: FRIEND_USER_SELECT,
        })
      : await prisma.user.findUnique({
          where: { id: input.userId },
          select: FRIEND_USER_SELECT,
        });
  if (!user) {
    return null;
  }
  const field = "username" in input ? "username" : "userId";
  return toFriendProfile(
    user,
    new FriendsApiError(404, field, "User not found"),
  );
}

export async function getFriendProfile(userId: string): Promise<FriendProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: FRIEND_USER_SELECT,
  });
  if (!user) {
    return null;
  }
  return toFriendProfile(
    user,
    new FriendsApiError(409, FORM_ERROR_KEY, "Complete your profile before using friends"),
  );
}

export async function getFriendProfileByUsername(
  username: string,
): Promise<FriendProfile | null> {
  const user = await prisma.user.findUnique({
    where: { username },
    select: FRIEND_USER_SELECT,
  });
  if (!user) {
    return null;
  }
  return toFriendProfile(
    user,
    new FriendsApiError(404, "username", "User not found"),
  );
}

export async function getFriendIds(userId: string): Promise<string[]> {
  const friendships = await prisma.friendship.findMany({
    where: {
      status: "accepted",
      OR: [{ requesterId: userId }, { addresseeId: userId }],
    },
    select: { requesterId: true, addresseeId: true },
  });
  return friendships.map((friendship) =>
    friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId,
  );
}

export async function listFriends(userId: string): Promise<FriendsResponse> {
  const [friendships, receivedRequests, sentRequests] = await prisma.$transaction([
    prisma.friendship.findMany({
      where: {
        status: "accepted",
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: {
        requesterId: true,
        requester: { select: FRIEND_USER_SELECT },
        addressee: { select: FRIEND_USER_SELECT },
      },
    }),
    prisma.friendship.findMany({
      where: { addresseeId: userId, status: "pending" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        requester: { select: FRIEND_USER_SELECT },
      },
    }),
    prisma.friendship.findMany({
      where: { requesterId: userId, status: "pending" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        createdAt: true,
        addressee: { select: FRIEND_USER_SELECT },
      },
    }),
  ]);

  const friends = friendships
    .map((friendship) =>
      toFriendProfile(friendship.requesterId === userId ? friendship.addressee : friendship.requester),
    )
    .sort((left, right) => (left.username < right.username ? -1 : left.username > right.username ? 1 : 0));

  return {
    friends,
    receivedRequests: receivedRequests.map((request) => ({
      requestId: request.id,
      user: toFriendProfile(request.requester),
      createdAt: request.createdAt.toISOString(),
    })),
    sentRequests: sentRequests.map((request) => ({
      requestId: request.id,
      user: toFriendProfile(request.addressee),
      createdAt: request.createdAt.toISOString(),
    })),
  };
}

export async function getFriendRelationship(
  userId: string,
  otherUserId: string,
): Promise<FriendRelationship> {
  const relationships = await prisma.friendship.findMany({
    where: {
      OR: [
        { requesterId: userId, addresseeId: otherUserId },
        { requesterId: otherUserId, addresseeId: userId },
      ],
    },
    select: { id: true, requesterId: true, status: true },
  });

  if (relationships.some((relationship) => relationship.status === "accepted")) {
    return { status: "friends", requestId: null };
  }

  const pendingRequest = relationships.find((relationship) => relationship.status === "pending");
  if (!pendingRequest) {
    return { status: "none", requestId: null };
  }

  const status: "request_sent" | "request_received" =
    pendingRequest.requesterId === userId ? "request_sent" : "request_received";
  return {
    status,
    requestId: pendingRequest.id,
  };
}

type SendFriendRequestResult =
  | { kind: "requested"; requestId: number; createdAt: Date }
  | { kind: "accepted" };

function isRetryableTransactionError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "P2034" || error.code === "P2002")
  );
}

export async function createFriendRequest(
  requesterId: string,
  addresseeId: string,
): Promise<SendFriendRequestResult> {
  if (requesterId === addresseeId) {
    throw new FriendsApiError(400, FORM_ERROR_KEY, "You cannot add yourself");
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await prisma.$transaction(
        async (transaction) => {
          const relationships = await transaction.friendship.findMany({
            where: {
              OR: [
                { requesterId, addresseeId },
                { requesterId: addresseeId, addresseeId: requesterId },
              ],
            },
            select: { id: true, requesterId: true, status: true },
          });

          for (const declined of relationships.filter(({ status }) => status === "declined")) {
            await transaction.friendship.delete({ where: { id: declined.id } });
          }

          const active = relationships.filter(({ status }) => status !== "declined");
          if (active.some(({ status }) => status === "accepted")) {
            throw new FriendsApiError(409, FORM_ERROR_KEY, "You are already friends");
          }

          const outgoing = active.find(
            ({ requesterId: from, status }) => from === requesterId && status === "pending",
          );
          if (outgoing) {
            throw new FriendsApiError(409, FORM_ERROR_KEY, "A friend request is already pending");
          }

          const incoming = active.find(
            ({ requesterId: from, status }) => from === addresseeId && status === "pending",
          );
          if (incoming) {
            await transaction.friendship.update({
              where: { id: incoming.id },
              data: { status: "accepted" },
            });
            return { kind: "accepted" };
          }

          const created = await transaction.friendship.create({
            data: { requesterId, addresseeId, status: "pending" },
            select: { id: true, createdAt: true },
          });
          return { kind: "requested", requestId: created.id, createdAt: created.createdAt };
        },
        { isolationLevel: "Serializable" },
      );
    } catch (error) {
      if (!isRetryableTransactionError(error)) {
        throw error;
      }
      if (attempt === 2) {
        throw new FriendsApiError(409, FORM_ERROR_KEY, "Please retry the friend request");
      }
    }
  }

  throw new FriendsApiError(409, FORM_ERROR_KEY, "Please retry the friend request");
}

export async function acceptFriendRequest(
  userId: string,
  requestId: number,
): Promise<string> {
  return prisma.$transaction(
    async (transaction) => {
      const request = await transaction.friendship.findUnique({
        where: { id: requestId },
        select: { requesterId: true, addresseeId: true, status: true },
      });
      if (!request) {
        throw new FriendsApiError(404, "requestId", "Friend request not found");
      }
      if (request.addresseeId !== userId) {
        throw new FriendsApiError(403, FORM_ERROR_KEY, "You cannot accept this friend request");
      }
      if (request.status !== "pending") {
        throw new FriendsApiError(409, "requestId", "Friend request is no longer pending");
      }

      const updated = await transaction.friendship.updateMany({
        where: { id: requestId, addresseeId: userId, status: "pending" },
        data: { status: "accepted" },
      });
      if (updated.count !== 1) {
        throw new FriendsApiError(409, "requestId", "Friend request is no longer pending");
      }
      return request.requesterId;
    },
    { isolationLevel: "Serializable" },
  );
}

async function deletePendingRequest(
  userId: string,
  requestId: number,
  role: "requester" | "addressee",
): Promise<void> {
  await prisma.$transaction(
    async (transaction) => {
      const request = await transaction.friendship.findUnique({
        where: { id: requestId },
        select: { requesterId: true, addresseeId: true, status: true },
      });
      if (!request) {
        throw new FriendsApiError(404, "requestId", "Friend request not found");
      }
      const ownerId = role === "requester" ? request.requesterId : request.addresseeId;
      if (ownerId !== userId) {
        throw new FriendsApiError(403, FORM_ERROR_KEY, "You cannot change this friend request");
      }
      if (request.status !== "pending") {
        throw new FriendsApiError(409, "requestId", "Friend request is no longer pending");
      }

      const deleted = await transaction.friendship.deleteMany({
        where: {
          id: requestId,
          [role === "requester" ? "requesterId" : "addresseeId"]: userId,
          status: "pending",
        },
      });
      if (deleted.count !== 1) {
        throw new FriendsApiError(409, "requestId", "Friend request is no longer pending");
      }
    },
    { isolationLevel: "Serializable" },
  );
  // The addressee's notification of this request has nothing left to answer (#142).
  await clearFriendRequest(requestId);
}

export function declineFriendRequest(userId: string, requestId: number): Promise<void> {
  return deletePendingRequest(userId, requestId, "addressee");
}

export function cancelFriendRequest(userId: string, requestId: number): Promise<void> {
  return deletePendingRequest(userId, requestId, "requester");
}

export async function removeFriend(userId: string, friendId: string): Promise<void> {
  if (userId === friendId) {
    throw new FriendsApiError(400, "userId", "You cannot remove yourself");
  }

  await prisma.$transaction(
    async (transaction) => {
      const friendship = await transaction.friendship.findFirst({
        where: {
          status: "accepted",
          OR: [
            { requesterId: userId, addresseeId: friendId },
            { requesterId: friendId, addresseeId: userId },
          ],
        },
        select: { id: true },
      });
      if (!friendship) {
        throw new FriendsApiError(404, "userId", "Friend not found");
      }

      const deleted = await transaction.friendship.deleteMany({
        where: { id: friendship.id, status: "accepted" },
      });
      if (deleted.count !== 1) {
        throw new FriendsApiError(404, "userId", "Friend not found");
      }
    },
    { isolationLevel: "Serializable" },
  );
}

export async function emitFriendRequest(
  requester: FriendProfile,
  addressee: FriendProfile,
  requestId: number,
  createdAt: Date,
): Promise<void> {
  await emitEvent(
    "friend:request",
    { requestId, from: requester, createdAt: createdAt.toISOString() },
    [addressee.id],
  );
  await notifyFriendRequest(requester.id, addressee.id, requestId);
}

export async function emitFriendAccepted(
  first: FriendProfile,
  second: FriendProfile,
): Promise<void> {
  await Promise.all([
    emitEvent("friend:accepted", { friend: second }, [first.id]),
    emitEvent("friend:accepted", { friend: first }, [second.id]),
  ]);
  // `first` is the user who accepted (or who asked back): `second` is told (#142).
  await notifyFriendAccepted(first.id, second.id);
}

export async function emitFriendRemoved(firstId: string, secondId: string): Promise<void> {
  await Promise.all([
    emitEvent("friend:removed", { userId: secondId }, [firstId]),
    emitEvent("friend:removed", { userId: firstId }, [secondId]),
  ]);
  // `firstId` removed the friendship: `secondId` is told (#142).
  await notifyFriendRemoved(firstId, secondId);
}
