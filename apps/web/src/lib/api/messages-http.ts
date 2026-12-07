import "server-only";
import { FORM_ERROR_KEY, toApiErrors } from "@juno/shared";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { MessagesApiError } from "@/lib/api/messages";

export async function withMessagesSession(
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
    if (error instanceof MessagesApiError) {
      return errorResponse(error.status, error.field, error.message);
    }
    console.error("Messages API request failed:", error);
    return errorResponse(500, FORM_ERROR_KEY, "Something went wrong");
  }
}

export function validationErrorResponse(error: Parameters<typeof toApiErrors>[0]): Response {
  return Response.json(toApiErrors(error), { status: 400 });
}

function errorResponse(status: number, field: string, message: string): Response {
  return Response.json({ errors: { [field]: message } }, { status });
}
