import { FORM_ERROR_KEY, type AvatarResponse } from "@juno/shared";

import { replaceUserImage } from "@/lib/api/avatar";
import { withUser } from "@/lib/api/require-user";
import { notifyAccount } from "@/lib/notifications/triggers";
import {
  AVATAR_ERROR,
  deleteAvatarFile,
  readAvatarUpload,
  saveAvatarFile,
} from "@/lib/avatar-files";

// PUT and DELETE /api/me/avatar (#42). Contract: docs/api/profile_routes.md, "Avatar".
//
// A route handler, not a Server Action: Next.js limits Server Action bodies to 1 MB.
//
// CSRF: the body is multipart/form-data, which an HTML form on another site
// CAN send, so the JSON-only check of the other routes does not apply here.
// What protects these routes:
// - they only answer to PUT and DELETE. An HTML form can only send GET and
//   POST, and a fetch from another site with PUT/DELETE needs a CORS preflight
//   (OPTIONS), which we never allow, so the browser never sends the request;
// - the session cookie is sameSite=lax: the browser does not attach it to a
//   PUT or DELETE started by another site.

const SERVER_ERROR = { errors: { [FORM_ERROR_KEY]: "Something went wrong" } };

// Upload or replace my avatar.
export const PUT = withUser(async (req, user) => {
  // The new file, while the database does not point to it yet. If anything
  // fails before that, it is deleted, so no orphan file stays in the folder.
  let pending: string | null = null;
  try {
    const upload = await readAvatarUpload(req);
    if (!upload.ok) {
      return Response.json({ errors: { avatar: AVATAR_ERROR } }, { status: 400 });
    }

    // 1. Write the file (new random name every time).
    pending = await saveAvatarFile(upload.bytes, upload.type);

    // 2. Point User.image to it, and learn which image it replaced.
    const result = await replaceUserImage(user.id, pending);
    const image = pending;
    if (!result.found) {
      // The account was deleted meanwhile.
      await deleteAvatarFile(image);
      pending = null;
      return Response.json({ errors: { [FORM_ERROR_KEY]: "You need to log in" } }, { status: 401 });
    }
    pending = null; // committed: from here on, this file is the current avatar

    // 3. Only now delete the old file (it is no longer used).
    await deleteAvatarFile(result.previous);
    await notifyAccount(user.id, "avatar_updated");

    // withUser adds Cache-Control: no-store to every response.
    return Response.json({ image } satisfies AvatarResponse);
  } catch (error) {
    console.error("Avatar upload failed:", error);
    await deleteAvatarFile(pending);
    return Response.json(SERVER_ERROR, { status: 500 });
  }
});

// Remove my avatar: back to the initials. Removing twice is not an error.
export const DELETE = withUser(async (_req, user) => {
  try {
    const result = await replaceUserImage(user.id, null);
    if (result.found) await deleteAvatarFile(result.previous);
    // Removing twice is not an error, and not a second notification.
    if (result.found && result.previous) await notifyAccount(user.id, "avatar_removed");
    return Response.json({ image: null } satisfies AvatarResponse);
  } catch (error) {
    console.error("Avatar delete failed:", error);
    return Response.json(SERVER_ERROR, { status: 500 });
  }
});
