import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Avatar files (#42). Contract: docs/api/profile_routes.md, "Avatar".
//
// The file is stored exactly as it was uploaded: no conversion, no resizing
// (the simplest design). Only its first bytes are read, to know its real type.

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_ERROR = "Use a JPG, PNG or WebP image up to 2 MB";

export type AvatarType = "jpg" | "png" | "webp";

export const AVATAR_CONTENT_TYPES: Record<AvatarType, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

// Room for the multipart wrapping around the file (boundary, part headers).
const FORM_OVERHEAD_BYTES = 64 * 1024;

// ---------------------------------------------------------------------------
// Real file type, from the first bytes ("magic bytes")
// ---------------------------------------------------------------------------

function hasBytes(bytes: Uint8Array, expected: number[], offset = 0): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((value, i) => bytes[offset + i] === value);
}

// The file name and the Content-Type are chosen by the sender, so they prove
// nothing: a PDF renamed photo.png is still a PDF. The first bytes of the
// file say what it really is.
export function detectAvatarType(bytes: Uint8Array): AvatarType | null {
  // JPG: FF D8 FF
  if (hasBytes(bytes, [0xff, 0xd8, 0xff])) return "jpg";
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (hasBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  // WebP: "RIFF", 4 bytes with the size, then "WEBP"
  if (hasBytes(bytes, [0x52, 0x49, 0x46, 0x46]) && hasBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "webp";
  }
  return null;
}

// ---------------------------------------------------------------------------
// File names
// ---------------------------------------------------------------------------

// A random UUID (v4, from randomUUID) and our own extension. Nothing else:
// no "/", no "..", no other character, so a name can never leave the folder.
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const FILE_NAME = new RegExp(`^${UUID}\\.(jpg|png|webp)$`);
const OWN_IMAGE = new RegExp(`^/avatars/(${UUID}\\.(?:jpg|png|webp))$`);

export function isAvatarFileName(name: string): boolean {
  return FILE_NAME.test(name);
}

// The type of a valid file name, from its extension (we chose it at upload).
export function avatarTypeOfFile(name: string): AvatarType | null {
  return (FILE_NAME.exec(name)?.[1] as AvatarType | undefined) ?? null;
}

// The file name inside User.image, only if it is one of OUR files
// ("/avatars/<uuid>.<ext>"). An OAuth user (#124) may have an external URL
// in image: that file is not ours, so it is never touched.
export function ownAvatarFile(image: string | null): string | null {
  return (image && OWN_IMAGE.exec(image)?.[1]) || null;
}

// ---------------------------------------------------------------------------
// The upload
// ---------------------------------------------------------------------------

export type AvatarUpload = { ok: true; bytes: Uint8Array; type: AvatarType } | { ok: false };

// Reads the multipart body of PUT /api/me/avatar: one file in the field
// "avatar", 1 byte to 2 MB, JPG, PNG or WebP by its content.
// Every problem gives the same answer: the contract's 400 under "avatar".
export async function readAvatarUpload(request: Request): Promise<AvatarUpload> {
  // Already too big from the header: refuse before reading the body.
  // (nginx stops anything above 5 MB before it reaches us.)
  const length = Number(request.headers.get("content-length"));
  if (length > AVATAR_MAX_BYTES + FORM_OVERHEAD_BYTES) return { ok: false };

  let form: FormData;
  try {
    // Throws when the body is not multipart/form-data (or urlencoded).
    form = await request.formData();
  } catch {
    return { ok: false };
  }

  const files = form.getAll("avatar");
  const file = files[0];
  if (files.length !== 1 || !(file instanceof File)) return { ok: false };
  if (file.size === 0 || file.size > AVATAR_MAX_BYTES) return { ok: false };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectAvatarType(bytes);
  if (!type) return { ok: false };
  return { ok: true, bytes, type };
}

// ---------------------------------------------------------------------------
// The folder
// ---------------------------------------------------------------------------

// In Docker, AVATAR_DIR is the volume (Gabriel, #42). In production it must
// be set: without it the files would be lost when the container is recreated,
// so the upload fails (500) instead. In local dev a folder in /tmp is enough.
export function avatarDir(): string {
  const dir = process.env.AVATAR_DIR;
  if (dir) return path.resolve(dir);
  if (process.env.NODE_ENV === "production") {
    throw new Error("AVATAR_DIR is not set");
  }
  return path.join(tmpdir(), "juno-avatars");
}

// Writes a new file with a random name and returns the path for User.image.
// The folder is created if it is missing. "wx": never overwrite a file.
export async function saveAvatarFile(bytes: Uint8Array, type: AvatarType): Promise<string> {
  const dir = avatarDir();
  await mkdir(dir, { recursive: true });
  const name = `${randomUUID()}.${type}`;
  await writeFile(path.join(dir, name), bytes, { flag: "wx", mode: 0o644 });
  return `/avatars/${name}`;
}

// Deletes the file of an image path, if it is one of ours. Never throws: it
// runs after the database has changed, so a file that cannot be deleted is
// only logged (an orphan file, not a broken account).
export async function deleteAvatarFile(image: string | null): Promise<void> {
  const name = ownAvatarFile(image);
  if (!name) return;
  try {
    await unlink(path.join(avatarDir(), name));
  } catch (error) {
    // Already gone: nothing to do.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Avatar file delete failed:", error);
    }
  }
}

// The bytes of a file, or null when the name is not valid or there is no
// such file.
export async function readAvatarFile(name: string): Promise<Buffer | null> {
  if (!isAvatarFileName(name)) return null;
  try {
    return await readFile(path.join(avatarDir(), name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
