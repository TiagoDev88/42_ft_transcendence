import { declineFriendRequest } from "@/lib/api/friends";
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

    await declineFriendRequest(userId, parsedId.data);
    return new Response(null, { status: 204 });
  });
}
