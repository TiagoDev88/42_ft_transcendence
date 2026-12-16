import { FORM_ERROR_KEY, toApiErrors, updateProfileSchema } from "@juno/shared";

import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";
import { notifyAccount } from "@/lib/notifications/triggers";
import { updateUserProfile } from "@/lib/api/users";

// PATCH /api/me/profile (#41). Contract: docs/api/profile_routes.md, "Edit profile".
export const PATCH = withUser(async (req, user) => {
  try {
    const body = await readJsonBody(req);
    if (body instanceof Response) return body;

    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(toApiErrors(parsed.error), { status: 400 });
    }

    const result = await updateUserProfile(user.id, parsed.data);
    if (!result.ok) {
      return Response.json(
        { errors: { username: "Username already taken" } },
        { status: 409 },
      );
    }

    await notifyAccount(user.id, "profile_updated");
    // withUser adds Cache-Control: no-store to every response.
    return Response.json(result.profile);
  } catch (error) {
    console.error("Profile update failed:", error);
    return Response.json(
      { errors: { [FORM_ERROR_KEY]: "Something went wrong" } },
      { status: 500 },
    );
  }
});
