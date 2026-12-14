import { notificationsQuerySchema, toApiErrors } from "@juno/shared";
import { withUser } from "@/lib/api/require-user";
import { listNotifications } from "@/lib/notifications/service";

// GET /api/notifications (#151): my notifications, newest first, and the
// unread count. Contract: docs/realtime/events.md, "Notifications".
export const GET = withUser(async (request, user) => {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = notificationsQuerySchema.safeParse(query);
  if (!parsed.success) {
    return Response.json(toApiErrors(parsed.error), { status: 400 });
  }
  try {
    return Response.json(await listNotifications(user.id, parsed.data));
  } catch (error) {
    console.error("Notifications request failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }
});
