import * as z from "zod";
import { usernameSchema } from "./auth.js";

/** Body for sending a friend request, identified by username or UUID. */
export const sendFriendRequestSchema = z.union([
  z.strictObject({ username: usernameSchema }),
  z.strictObject({ userId: z.uuid() }),
]);

export const friendUserIdSchema = z.uuid();

/** Positive integer ID used by accept, decline, and cancel request routes. */
export const friendRequestIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, { error: "Invalid request ID" })
  .transform(Number)
  .pipe(z.int().positive());

export const friendRelationshipStatusSchema = z.enum([
  "none",
  "request_sent",
  "request_received",
  "friends",
]);

export const friendRelationshipSchema = z.union([
  z.strictObject({
    status: z.enum(["none", "friends"]),
    requestId: z.null(),
  }),
  z.strictObject({
    status: z.enum(["request_sent", "request_received"]),
    requestId: z.int().positive(),
  }),
]);

export type FriendProfile = {
  id: string;
  username: string;
  name: string;
  image: string | null;
};

export type FriendRequestSummary = {
  requestId: number;
  user: FriendProfile;
  createdAt: string;
};

export type FriendsResponse = {
  friends: FriendProfile[];
  receivedRequests: FriendRequestSummary[];
  sentRequests: FriendRequestSummary[];
};

export type FriendRelationship = z.infer<typeof friendRelationshipSchema>;

export type SendFriendRequestResponse =
  | { status: "request_sent"; requestId: number }
  | { status: "friends"; friend: FriendProfile };

export type SendFriendRequestInput = z.infer<typeof sendFriendRequestSchema>;
