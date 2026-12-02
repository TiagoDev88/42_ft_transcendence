import {
  createFriendRequest,
  emitFriendAccepted,
  emitFriendRequest,
  findFriendProfile,
  getFriendProfile,
} from "@/lib/api/friends";
import {
  invalidJsonResponse,
  validationErrorResponse,
  withFriendSession,
} from "@/lib/api/friends-http";
import { FORM_ERROR_KEY, sendFriendRequestSchema } from "@juno/shared";

export function POST(request: Request) {
  return withFriendSession(request, async (requesterId) => {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return invalidJsonResponse();
    }

    const parsedBody = sendFriendRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      return validationErrorResponse(parsedBody.error);
    }

    const addressee = await findFriendProfile(parsedBody.data);
    if (!addressee) {
      const field = "username" in parsedBody.data ? "username" : "userId";
      return Response.json({ errors: { [field]: "User not found" } }, { status: 404 });
    }
    if (addressee.id === requesterId) {
      return Response.json(
        { errors: { [FORM_ERROR_KEY]: "You cannot add yourself" } },
        { status: 400 },
      );
    }

    const requester = await getFriendProfile(requesterId);
    if (!requester) {
      return Response.json(
        { errors: { [FORM_ERROR_KEY]: "You need to log in" } },
        { status: 401 },
      );
    }

    const result = await createFriendRequest(requesterId, addressee.id);
    if (result.kind === "requested") {
      await emitFriendRequest(requester, addressee, result.requestId, result.createdAt);
      return Response.json(
        { status: "request_sent", requestId: result.requestId },
        { status: 201 },
      );
    }

    await emitFriendAccepted(requester, addressee);
    return Response.json({ status: "friends", friend: addressee });
  });
}
