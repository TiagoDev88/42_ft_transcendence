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
