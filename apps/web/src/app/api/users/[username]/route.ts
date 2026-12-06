import { getUserProfile } from "@/lib/api/users";
import { withUser } from "@/lib/api/require-user";
import { FORM_ERROR_KEY } from "@juno/shared";

type RouteContext = { params: Promise<{ username: string }> };

export const GET = withUser<RouteContext>(async (_req, user, ctx) => {
  try {
    const { username } = await ctx.params;

    const profile = await getUserProfile(user.id, username);
    if (!profile) {
      return Response.json(
        { errors: { username: "User not found" } },
        { status: 404 },
      );
    }

    // withUser adds Cache-Control: no-store to every response.
    return Response.json(profile);
  } catch (error) {
    console.error("Profile request failed:", error);
    return Response.json(
      { errors: { [FORM_ERROR_KEY]: "Something went wrong" } },
      { status: 500 },
    );
  }
});
