import { withUser } from "@/lib/api/require-user";
import { markAllNotificationsRead } from "@/lib/notifications/service";

// POST /api/notifications/read-all (#151): marks all my notifications as read.
// No body. CSRF: a form on another site can send a POST, but the session
// cookie is sameSite=lax, so the browser does not attach it to that POST, and
// the route answers 401. Answers { updated: <how many changed> }.
export const POST = withUser(async (_request, user) => {
  try {
    return Response.json({ updated: await markAllNotificationsRead(user.id) });
  } catch (error) {
    console.error("Mark all notifications read failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }
});
