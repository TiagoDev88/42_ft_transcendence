import "server-only";
import { intra42Enabled } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

// How a user can log in (#128, auth D-5), for Edit profile:
// - password: false for a user who only signs in with 42, so the page hides
//   "Change password" (PUT /api/me/password answers 400 for them).
// - intra42: true when a 42 account is linked; otherwise the page shows
//   "Link 42" (POST /api/auth/link-social), but only when intra42Available.
export type LoginMethods = {
  password: boolean;
  intra42: boolean;
  intra42Available: boolean;
};

type AccountRow = { providerId: string; password: string | null };

export function loginMethodsFrom(accounts: AccountRow[], available: boolean): LoginMethods {
  return {
    password: accounts.some((a) => a.providerId === "credential" && a.password !== null),
    intra42: accounts.some((a) => a.providerId === "intra42"),
    intra42Available: available,
  };
}

// Server function (no HTTP route): the page already knows the user from the session.
export async function getLoginMethods(userId: string): Promise<LoginMethods> {
  const accounts = await prisma.account.findMany({
    where: { userId },
    select: { providerId: true, password: true },
  });
  return loginMethodsFrom(accounts, intra42Enabled);
}
