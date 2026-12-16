import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { genericOAuth, username } from "better-auth/plugins";
import { prisma } from "@/lib/prisma";
import { nextCookies } from "better-auth/next-js";
import { isValidUsername, oauthDisplayName, pickFreeUsername, usernameBase } from "@/lib/oauth-user";
import { notifyAccount, notifyWelcome } from "@/lib/notifications/triggers";

// Sign in with 42 (#126, auth D-5): only when both values are in .env (#127).
// Without them the app starts normally and the provider "intra42" does not exist.
const ftClientId = process.env.FT_CLIENT_ID;
const ftClientSecret = process.env.FT_CLIENT_SECRET;
export const intra42Enabled = Boolean(ftClientId && ftClientSecret);
const fortyTwo =
  intra42Enabled && ftClientId && ftClientSecret
    ? [
        genericOAuth({
          config: [
            {
              // Callback registered on the 42 intra: PUBLIC_ORIGIN + /api/auth/callback/intra42
              providerId: "intra42",
              name: "42",
              authorizationUrl: "https://api.intra.42.fr/oauth/authorize",
              tokenUrl: "https://api.intra.42.fr/oauth/token",
              userInfoUrl: "https://api.intra.42.fr/v2/me",
              clientId: ftClientId,
              clientSecret: ftClientSecret,
              scopes: ["public"],
              // /v2/me has "displayname", not "name". The account is the 42 "id"
              // (Better Auth's default for plain OAuth), which never changes.
              // No image: next/image only shows our own files (#42), and the
              // user can upload an avatar in settings.
              mapProfileToUser: (profile) => ({
                // Checked and, if needed, replaced by the user.create hook below.
                name: String(profile.displayname || profile.login || ""),
                image: undefined,
              }),
            },
          ],
        }),
      ]
    : [];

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

  // Account linking (auth D-5, decision B agreed by the team on 2026-12-09): an
  // OAuth login never joins an existing account just because the email is the
  // same. Our emails are not verified, so someone could sign up with another
  // person's email and then get into their account. Login with an email that
  // already exists ends on /login?error=account_not_linked.
  //
  // Linking is explicit (#128): a logged-in user calls our POST /api/me/link-42
  // from Edit profile, which checks the password and then starts the 42 login.
  // They proved both accounts are theirs (the password and the 42 login), so:
  // - trustedProviders: 42 does not say whether the email is verified, and
  //   Better Auth refuses to link an unverified email from an untrusted provider.
  // - allowDifferentEmails: most users sign up with a personal email, not the
  //   42 one. Both options only apply to explicit linking, because implicit
  //   linking is off (disableImplicitLinking).
  account: {
    accountLinking: {
      disableImplicitLinking: true,
      trustedProviders: ["intra42"],
      allowDifferentEmails: true,
    },
    // Better Auth saves the 42 access and refresh tokens in Account. We never
    // use them, but they would let anyone who reads the database call the 42
    // API as that user, so they are encrypted with BETTER_AUTH_SECRET.
    encryptOAuthTokens: true,
  },

  // Errors in the OAuth callback (denied consent, invalid state, account not
  // linked...) go to our login page with ?error=<code>, not to Better Auth's
  // /api/auth/error page, which the allowlist closes (#216).
  onAPIError: {
    errorURL: "/login",
  },

  databaseHooks: {
    // A user created by an OAuth login has no username (POST /api/register
    // always sends one). Pick a free one from the email and check the name
    // with our profile rules. The username plugin's own hook runs before this
    // one, so the username is checked here with our sign-up rule (usernameSchema).
    // Two new users getting the same name at the same moment: the unique
    // index refuses the second insert and that login ends on /login?error=...;
    // trying again picks another name.
    user: {
      create: {
        before: async (user) => {
          if ("username" in user && user.username) return;
          const base = usernameBase(typeof user.email === "string" ? user.email : "");
          const picked = await pickFreeUsername(base, async (candidate) =>
            Boolean(await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } })),
          );
          if (!picked || !isValidUsername(picked)) return false;
          return { data: { ...user, username: picked, name: oauthDisplayName(user.name, picked) } };
        },
        // Account created (sign-up or first 42 login): the first notification
        // (#142). Better Auth runs `after` hooks once the transaction is
        // committed, and notify() never throws, so the sign-up cannot fail here.
        after: async (user) => {
          await notifyWelcome(user.id);
        },
      },
    },
    // 42 linked to an existing account (#128): the account has another login
    // too. A first 42 login, which creates the user, gets the welcome instead.
    account: {
      create: {
        after: async (account) => {
          if (account.providerId !== "intra42") return;
          const logins = await prisma.account.count({ where: { userId: account.userId } }).catch(() => 0);
          if (logins > 1) await notifyAccount(account.userId, "intra42_linked");
        },
      },
    },
    // Privacy Policy (#165): Better Auth does not delete expired sessions on its own,
    // so each new session first removes the expired ones.
    session: {
      create: {
        before: async () => {
          await prisma.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
        },
      },
    },
  },

  plugins: [
    username({
      minUsernameLength: 3,
      maxUsernameLength: 20,
      displayUsername: false,
    }),
    ...fortyTwo,
    nextCookies(),
  ],

  advanced: {
    database: { generateId: "uuid" },
    useSecureCookies: true,
  },
});
