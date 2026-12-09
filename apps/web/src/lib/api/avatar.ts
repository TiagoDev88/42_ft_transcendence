import "server-only";

import { prisma } from "@/lib/prisma";

// Database side of the avatar (#42). The files themselves: lib/avatar-files.ts.
//
// Both functions read the current User.image and change the row in ONE
// transaction, with the row locked (SELECT ... FOR UPDATE), the same lock as
// the API key cap (api-keys.ts). Two requests of the same user at the same
// time wait for each other, so each one gets back the image that it really
// replaced. The caller deletes that old file only after the commit, so:
// - the file that is now in User.image is never deleted;
// - no replaced file is forgotten (no orphan from two parallel uploads).

type Replaced = { found: false } | { found: true; previous: string | null };

// Sets User.image (a new "/avatars/..." path, or null) and returns the value
// it replaced. found: false when the user no longer exists (account deleted
// meanwhile).
export async function replaceUserImage(userId: string, image: string | null): Promise<Replaced> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ image: string | null }[]>`
      SELECT image FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`;
    if (rows.length === 0) return { found: false };
    await tx.user.update({ where: { id: userId }, data: { image } });
    return { found: true, previous: rows[0].image };
  });
}

// Deletes the User row (the database deletes the rest, onDelete: Cascade) and
// returns the image it had, so DELETE /api/me can delete the file too.
// found: false when the user was already gone (two clicks at once).
export async function deleteUserWithImage(userId: string): Promise<Replaced> {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ image: string | null }[]>`
      SELECT image FROM "user" WHERE id = ${userId}::uuid FOR UPDATE`;
    if (rows.length === 0) return { found: false };
    await tx.user.delete({ where: { id: userId } });
    return { found: true, previous: rows[0].image };
  });
}
