import { emitFriendRemoved, getFriendProfile, removeFriend, FriendsApiError } from "@/lib/api/friends";
import {
  invalidUserIdResponse,
  withFriendSession,
} from "@/lib/api/friends-http";
import { friendUserIdSchema } from "@juno/shared";

type RouteContext = { params: Promise<{ userId: string }> };

export function DELETE(request: Request, context: RouteContext) {
  return withFriendSession(request, async (userId) => {
    const { userId: rawFriendId } = await context.params;
    const parsedId = friendUserIdSchema.safeParse(rawFriendId);
    if (!parsedId.success) {
      return invalidUserIdResponse();
    }

    const friend = await getFriendProfile(parsedId.data);
    if (!friend) {
      throw new FriendsApiError(404, "userId", "Friend not found");
    }

    await removeFriend(userId, friend.id);
    await emitFriendRemoved(userId, friend.id);
    return new Response(null, { status: 204 });
  });
}
