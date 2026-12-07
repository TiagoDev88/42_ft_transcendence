import { createApiKeySchema, toApiErrors } from "@juno/shared";
import { createApiKey, listApiKeys } from "@/lib/api/api-keys";
import { readJsonBody } from "@/lib/api/read-json-body";
import { withUser } from "@/lib/api/require-user";

// API keys page (#44). Contract: docs/api/api_key_routes.md.

export const GET = withUser(async (_request, user) => {
  try {
    return Response.json(await listApiKeys(user.id));
  } catch (error) {
    console.error("API keys request failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }
});

export const POST = withUser(async (request, user) => {
  try {
    // JSON only: 415 / 400 (CSRF, see me/password).
    const body = await readJsonBody(request);
    if (body instanceof Response) return body;

    const result = createApiKeySchema.safeParse(body);
    if (!result.success) {
      return Response.json(toApiErrors(result.error), { status: 400 });
    }

    const created = await createApiKey(user.id, result.data.name);
    if (!created) {
      return Response.json(
        { errors: { "_": "Revoke a key to create a new one" } },
        { status: 409 },
      );
    }
    return Response.json(created, { status: 201 });
  } catch (error) {
    console.error("API keys request failed:", error);
    return Response.json({ errors: { "_": "Something went wrong" } }, { status: 500 });
  }
});
