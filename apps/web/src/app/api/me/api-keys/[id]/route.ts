import { apiKeyIdSchema } from "@juno/shared";
import { deleteApiKey } from "@/lib/api/api-keys";
import { withUser } from "@/lib/api/require-user";
import { notifyAccount } from "@/lib/notifications/triggers";

type RouteContext = { params: Promise<{ id: string }> };

export const DELETE = withUser<RouteContext>(async (_request, user, ctx) => {
  try {
    const { id } = await ctx.params;

    const parsed = apiKeyIdSchema.safeParse(id);
    if (!parsed.success) {
      return Response.json({ errors: { id: "Invalid API key id" } }, { status: 400 });
    }

    const deleted = await deleteApiKey(user.id, parsed.data);
    if (!deleted) {
      return Response.json({ errors: { id: "API key not found" } }, { status: 404 });
    }
    await notifyAccount(user.id, "api_key_revoked");
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("API keys request failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }
});
