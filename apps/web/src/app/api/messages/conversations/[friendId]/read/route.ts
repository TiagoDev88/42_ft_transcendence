import { messageUserIdSchema } from "@juno/shared";
import { markConversationRead } from "@/lib/api/messages";
import { validationErrorResponse, withMessagesSession } from "@/lib/api/messages-http";

type RouteContext = { params: Promise<{ friendId: string }> };

export function POST(request: Request, context: RouteContext) {
  return withMessagesSession(request, async (userId) => {
    const { friendId: rawFriendId } = await context.params;
    const parsedFriendId = messageUserIdSchema.safeParse(rawFriendId);
    if (!parsedFriendId.success) {
      return validationErrorResponse(parsedFriendId.error);
    }

    await markConversationRead(userId, parsedFriendId.data);
    return new Response(null, { status: 204 });
  });
}
