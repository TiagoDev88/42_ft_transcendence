import { notificationIdSchema, toApiErrors, updateNotificationSchema } from "@juno/shared";
import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";
import { deleteNotification, setNotificationRead } from "@/lib/notifications/service";

// One of my notifications (#151). Someone else's id answers 404, the same as
// an id that does not exist, so the route never tells whether it exists.
// Contract: docs/realtime/events.md, "Notifications".

type RouteContext = { params: Promise<{ id: string }> };

const NOT_FOUND = { errors: { id: "Notification not found" } };
const SERVER_ERROR = { errors: { "_": "Something went wrong" } };

async function parseId(ctx: RouteContext): Promise<number | null> {
  const parsed = notificationIdSchema.safeParse((await ctx.params).id);
  return parsed.success ? parsed.data : null;
}

// Mark as read, or unread again: { "read": true | false }.
export const PATCH = withUser<RouteContext>(async (request, user, ctx) => {
  const id = await parseId(ctx);
  if (id === null) {
    return Response.json({ errors: { id: "Invalid notification ID" } }, { status: 400 });
  }
  // JSON only: 415 / 400 (CSRF, see me/password).
  const body = await readJsonBody(request);
  if (body instanceof Response) return body;
  const parsed = updateNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(toApiErrors(parsed.error), { status: 400 });
  }

  try {
    const notification = await setNotificationRead(user.id, id, parsed.data.read);
    return notification ? Response.json(notification) : Response.json(NOT_FOUND, { status: 404 });
  } catch (error) {
    console.error("Notification update failed:", error);
    return Response.json(SERVER_ERROR, { status: 500 });
  }
});

export const DELETE = withUser<RouteContext>(async (_request, user, ctx) => {
  const id = await parseId(ctx);
  if (id === null) {
    return Response.json({ errors: { id: "Invalid notification ID" } }, { status: 400 });
  }
  try {
    const deleted = await deleteNotification(user.id, id);
    return deleted ? new Response(null, { status: 204 }) : Response.json(NOT_FOUND, { status: 404 });
  } catch (error) {
    console.error("Notification delete failed:", error);
    return Response.json(SERVER_ERROR, { status: 500 });
  }
});
