import { FORM_ERROR_KEY } from "@juno/shared";

import { AVATAR_CONTENT_TYPES, avatarTypeOfFile, readAvatarFile } from "@/lib/avatar-files";

// GET /avatars/<uuid>.<ext> (#42): serves an uploaded avatar from AVATAR_DIR
// (the Docker volume). Our own route, not nginx: nginx needs no volume and no
// new location, and the file name is checked here.
//
// Path traversal: only names that match "<uuid v4>.(jpg|png|webp)" are read
// (readAvatarFile checks it). "../../etc/passwd", "%2e%2e%2f..." (Next.js
// decodes it before we see it) or any other name is a 404.
//
// No session check here, and the proxy skips this path too: next/image's
// optimizer requests the file without the user's cookie. The names are random
// UUIDs that nobody can guess, and they are only shown to logged-in users
// (profiles, friends, chat).

type RouteContext = { params: Promise<{ file: string }> };

function notFound(): Response {
  return Response.json(
    { errors: { [FORM_ERROR_KEY]: "Not found" } },
    { status: 404, headers: { "X-Content-Type-Options": "nosniff" } },
  );
}

export async function GET(_req: Request, ctx: RouteContext): Promise<Response> {
  const { file } = await ctx.params;
  const type = avatarTypeOfFile(file);
  if (!type) return notFound();

  try {
    const bytes = await readAvatarFile(file);
    if (!bytes) return notFound();

    return new Response(new Uint8Array(bytes), {
      headers: {
        // From our own extension, which came from the file's real first bytes.
        "Content-Type": AVATAR_CONTENT_TYPES[type],
        // The browser must trust that type and never guess another one
        // (for example run a file as HTML).
        "X-Content-Type-Options": "nosniff",
        "Content-Length": String(bytes.length),
        // A file never changes: a new avatar gets a new name. "private": only
        // the user's own browser keeps a copy, no shared cache.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("Avatar read failed:", error);
    return Response.json(
      { errors: { [FORM_ERROR_KEY]: "Something went wrong" } },
      { status: 500 },
    );
  }
}
