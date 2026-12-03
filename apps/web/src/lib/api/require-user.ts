import { getSessionUser, type SessionUser } from "./session";
import { redirect } from "next/navigation";

// Private route handlers call this first (#39).
export async function requireUser(): Promise<SessionUser | Response> {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ errors: { "_": "You need to log in" } }, { status: 401 });
  }
  return user;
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
