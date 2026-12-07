import { chatHistoryQuerySchema, sendMessageSchema } from "@juno/shared";
import { readJsonBody } from "@/lib/api/read-json-body";
import {
  getConversationHistory,
  sendMessage,
} from "@/lib/api/messages";
import {
  validationErrorResponse,
  withMessagesSession,
} from "@/lib/api/messages-http";

export function GET(request: Request) {
  return withMessagesSession(request, async (userId) => {
    const query = Object.fromEntries(new URL(request.url).searchParams);
    const parsedQuery = chatHistoryQuerySchema.safeParse(query);
    if (!parsedQuery.success) {
      return validationErrorResponse(parsedQuery.error);
    }

    return Response.json(
      await getConversationHistory(userId, parsedQuery.data.friendId, parsedQuery.data),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}

export function POST(request: Request) {
  return withMessagesSession(request, async (userId) => {
    const body = await readJsonBody(request);
    if (body instanceof Response) {
      return body;
    }

    const parsedBody = sendMessageSchema.safeParse(body);
    if (!parsedBody.success) {
      return validationErrorResponse(parsedBody.error);
    }

    return Response.json(
      await sendMessage(userId, parsedBody.data.receiverId, parsedBody.data.content),
      { status: 201 },
    );
  });
}
