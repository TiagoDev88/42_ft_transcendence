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

  // Sign up only through POST /api/register, which validates with Zod (auth D-2).
  // Blocks the HTTP route only: auth.api.signUpEmail still works on the server.
  disabledPaths: ["/sign-up/email"],

  /*socialProviders: {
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
