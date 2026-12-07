import {
  activityFeedQuerySchema,
  FORM_ERROR_KEY,
  toApiErrors,
} from "@juno/shared";
import { getActivity } from "@/lib/api/activity";
import { withUser } from "@/lib/api/require-user";

export const GET = withUser(async (request, user) => {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const parsedQuery = activityFeedQuerySchema.safeParse(query);
  if (!parsedQuery.success) {
    return Response.json(toApiErrors(parsedQuery.error), { status: 400 });
  }

  try {
    return Response.json(await getActivity(user.id, parsedQuery.data));
  } catch (error) {
    console.error("Activity request failed:", error);
    return Response.json(
      { errors: { [FORM_ERROR_KEY]: "Something went wrong" } },
      { status: 500 },
    );
  }
});
