import { listConversations } from "@/lib/api/messages";
import { withMessagesSession } from "@/lib/api/messages-http";

export function GET(request: Request) {
  return withMessagesSession(request, async (userId) =>
    Response.json(await listConversations(userId), {
      headers: { "Cache-Control": "no-store" },
    }),
  );
}
