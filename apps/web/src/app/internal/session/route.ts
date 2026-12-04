import { hasInternalSecret } from "@/lib/internal-auth";
import { getSessionUser } from "@/lib/api/session";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!hasInternalSecret(request)) {
    return Response.json({ errors: { "_": "Invalid internal secret" } }, { status: 403, headers: NO_STORE });
  }

  const user = await getSessionUser();
  if (!user) {
    return Response.json({ errors: { "_": "Not logged in" } }, { status: 401, headers: NO_STORE });
  }

  const { id, username, name } = user;
  return Response.json({ id, username, name }, { headers: NO_STORE });
}
