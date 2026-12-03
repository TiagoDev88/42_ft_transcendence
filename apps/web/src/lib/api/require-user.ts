import { getSessionUser, type SessionUser } from "./session";
import { redirect } from "next/navigation";

// Wraps a private route handler (#39): without a session it answers 401 and the
// handler never runs, so nobody can forget the check.
export function withUser<C>(
  handler: (req: Request, user: SessionUser, ctx: C) => Promise<Response>,
) {
  return async (req: Request, ctx: C) => {
    const user = await getSessionUser();
    if (!user) {
      return Response.json({ errors: { "_": "You need to log in" } }, { status: 401 });
    }
    return handler(req, user, ctx);
  };
}

// Private pages call this (#39). The proxy already sends visitors without a
// cookie to /login?next=...; this catches expired or fake cookies.
export async function requirePageUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

// /login and /register call this (#39): someone already logged in goes home.
// It checks the database, not just the cookie, so an expired cookie never
// causes a redirect loop with the proxy.
export async function redirectIfLoggedIn(): Promise<void> {
  const user = await getSessionUser();
  if (user) {
    redirect("/");
  }
}
