import { getUserList } from "@/lib/api/users";
import { withUser } from "@/lib/api/require-user";
import { FORM_ERROR_KEY, listPageSchema, listStatusSchema, toApiErrors } from "@juno/shared";
import * as z from "zod";

type RouteContext = { params: Promise<{ username: string; status: string }> };

// status and page are validated together, so the 400 lists every wrong field.
const querySchema = z.object({
  status: listStatusSchema,
  page: listPageSchema,
});

export const GET = withUser<RouteContext>(async (req, _user, ctx) => {
  try {
    const { username, status } = await ctx.params;
    const page = new URL(req.url).searchParams.get("page") ?? "1";

    const parsed = querySchema.safeParse({ status, page });
    if (!parsed.success) {
      return Response.json(toApiErrors(parsed.error), { status: 400 });
    }

    const list = await getUserList(username, parsed.data.status, parsed.data.page);
    if (!list) {
      return Response.json({ errors: { username: "User not found" } }, { status: 404 });
    }

    // withUser adds Cache-Control: no-store to every response.
    return Response.json(list);
  } catch (error) {
    console.error("User list request failed:", error);
    return Response.json(
      { errors: { [FORM_ERROR_KEY]: "Something went wrong" } },
      { status: 500 },
    );
  }
});
