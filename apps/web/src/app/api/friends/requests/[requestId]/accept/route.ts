import {
  acceptFriendRequest,
  emitFriendAccepted,
  getFriendProfile,
  FriendsApiError,
} from "@/lib/api/friends";
import {
  invalidRequestIdResponse,
  withFriendSession,
} from "@/lib/api/friends-http";
import { friendRequestIdSchema } from "@juno/shared";

type RouteContext = { params: Promise<{ requestId: string }> };

export function POST(request: Request, context: RouteContext) {
  return withFriendSession(request, async (userId) => {
    const { requestId: rawRequestId } = await context.params;
    const parsedId = friendRequestIdSchema.safeParse(rawRequestId);
    if (!parsedId.success) {
      return invalidRequestIdResponse();
    }

    const friendId = await acceptFriendRequest(userId, parsedId.data);
    const [user, friend] = await Promise.all([
      getFriendProfile(userId),
      getFriendProfile(friendId),
    ]);
    if (!user || !friend) {
      throw new FriendsApiError(404, "requestId", "Friend request not found");
    }

    await emitFriendAccepted(user, friend);
    return Response.json({ status: "friends", friend });
  });
}
