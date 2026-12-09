import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins";
import { prisma } from "@/lib/prisma";
import { nextCookies } from "better-auth/next-js";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  // Sign up only through POST /api/register and log in only through POST /api/login,
  // which validate the body with Zod (auth D-2). Login is by email, so the username
  // route is closed too. The password changes only through PUT /api/me/password
  // (#173). The profile changes only through PATCH /api/me/profile (#41) and the
  // avatar only through PUT/DELETE /api/me/avatar (#42): /update-user would accept
  // any name, username or image without our rules, and an image pointing to
  // another user's avatar file, which DELETE /api/me/avatar would then delete.
  // This blocks the HTTP routes only: auth.api.* calls on the server still work.
  // Second layer only (#216): the catch-all app/api/auth/[...all]/route.ts already
  // answers 404 to every path outside the allowlist in lib/auth-routes.ts.
  disabledPaths: [
    "/sign-up/email",
    "/sign-in/email",
    "/sign-in/username",
    "/change-password",
    "/update-user",
  ],

  // Privacy Policy (#165): Better Auth does not delete expired sessions on its own,
  // so each new session first removes the expired ones.
  databaseHooks: {
    session: {
      create: {
        before: async () => {
          await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
        },
      },
    },
  },

  /*
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID as string,
      clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
    },
  },
  Here I put when I want to use social providers, but for now I will not use them.
  */

  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 20,
      displayUsername: false,
    }),
    nextCookies(),
  ],

  advanced: {
    database: { generateId: "uuid" },
    useSecureCookies: true,
  },
});
