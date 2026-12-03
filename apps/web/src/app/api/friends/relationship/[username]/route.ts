import {
  FriendsApiError,
  getFriendProfileByUsername,
  getFriendRelationship,
} from "@/lib/api/friends";
import { withFriendSession } from "@/lib/api/friends-http";
import { usernameSchema } from "@juno/shared";

type RouteContext = { params: Promise<{ username: string }> };

export function GET(request: Request, context: RouteContext) {
  return withFriendSession(request, async (userId) => {
    const { username } = await context.params;
    const parsedUsername = usernameSchema.safeParse(username);
    if (!parsedUsername.success) {
      return Response.json(
        { errors: { username: "3 to 20 characters: a-z, 0-9 and _" } },
        { status: 400 },
      );
    }

    const friend = await getFriendProfileByUsername(parsedUsername.data);
    if (!friend) {
      return Response.json({ errors: { username: "User not found" } }, { status: 404 });
    }
    if (friend.id === userId) {
      throw new FriendsApiError(400, "username", "You cannot check a friendship with yourself");
    }

    return Response.json(await getFriendRelationship(userId, friend.id), {
      headers: { "Cache-Control": "no-store" },
    });
  });
}
