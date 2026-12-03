import { listFriends } from "@/lib/api/friends";
import { withFriendSession } from "@/lib/api/friends-http";

export function GET(request: Request) {
  return withFriendSession(request, async (userId) =>
    Response.json(await listFriends(userId), {
      headers: { "Cache-Control": "no-store" },
    }),
  );
}
