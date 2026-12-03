import "server-only";
import { FORM_ERROR_KEY, toApiErrors } from "@juno/shared";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { FriendsApiError } from "@/lib/api/friends";

export async function withFriendSession(
  request: Request,
  handler: (userId: string) => Promise<Response>,
): Promise<Response> {
  await connection();
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      return errorResponse(401, FORM_ERROR_KEY, "You need to log in");
    }
    return await handler(session.user.id);
  } catch (error) {
    return handleFriendsApiError(error);
  }
}

export function invalidJsonResponse(): Response {
  return errorResponse(400, FORM_ERROR_KEY, "Invalid JSON");
}

export function invalidRequestIdResponse(): Response {
  return errorResponse(400, "requestId", "Invalid request ID");
}

export function invalidUserIdResponse(): Response {
  return errorResponse(400, "userId", "Invalid user ID");
}

export function validationErrorResponse(error: Parameters<typeof toApiErrors>[0]): Response {
  return Response.json(toApiErrors(error), { status: 400 });
}

function errorResponse(status: number, field: string, message: string): Response {
  return Response.json({ errors: { [field]: message } }, { status });
}

function handleFriendsApiError(error: unknown): Response {
  if (error instanceof FriendsApiError) {
    return errorResponse(error.status, error.field, error.message);
  }
  console.error("Friends API request failed:", error);
  return errorResponse(500, FORM_ERROR_KEY, "Something went wrong");
}
