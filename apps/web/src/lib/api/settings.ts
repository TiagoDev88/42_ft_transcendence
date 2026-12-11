import { FORM_ERROR_KEY, type AvatarResponse, type UserProfile } from "@juno/shared";

import type { ProfileFormInput } from "@/lib/profile-schemas";

// Edit profile (#98, #202): the routes of docs/api/profile_routes.md, called
// from the browser with the session cookie.
//   PATCH  /api/me/profile   updateProfile   (#41)
//   PUT    /api/me/avatar    uploadAvatar    (#42, multipart, field "avatar")
//   DELETE /api/me/avatar    removeAvatar    (#42)
//   PUT    /api/me/password  changePassword  (#173)
//   DELETE /api/me           deleteAccount   (#167)
// Every error comes back as { errors: { field: message } } (D-2), "_" when it
// belongs to no field; the forms show it under the field or in a toast.

export type SettingsResult<T = undefined> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

const OFFLINE = { [FORM_ERROR_KEY]: "No connection. Check your internet and try again" };
const UNKNOWN = { [FORM_ERROR_KEY]: "Something went wrong" };

async function call<T>(path: string, init: RequestInit): Promise<SettingsResult<T>> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, cache: "no-store" });
  } catch {
    return { ok: false, errors: OFFLINE };
  }
  if (response.status === 401) {
    return { ok: false, errors: { [FORM_ERROR_KEY]: "Your session ended. Log in again" } };
  }
  const body: unknown = response.status === 204 ? undefined : await response.json().catch(() => undefined);
  if (response.ok) return { ok: true, data: body as T };
  const errors = (body as { errors?: Record<string, string> } | undefined)?.errors;
  return { ok: false, errors: errors && Object.keys(errors).length > 0 ? errors : UNKNOWN };
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

// An empty bio is saved as "no bio" (null), as the profile page expects.
export function updateProfile(input: ProfileFormInput): Promise<SettingsResult<UserProfile>> {
  return call("/api/me/profile", json("PATCH", { ...input, bio: input.bio || null }));
}

export function uploadAvatar(file: File): Promise<SettingsResult<AvatarResponse>> {
  const form = new FormData();
  form.append("avatar", file);
  return call("/api/me/avatar", { method: "PUT", body: form });
}

export function removeAvatar(): Promise<SettingsResult<AvatarResponse>> {
  return call("/api/me/avatar", { method: "DELETE" });
}

export function changePassword(currentPassword: string, newPassword: string): Promise<SettingsResult> {
  return call("/api/me/password", json("PUT", { currentPassword, newPassword }));
}

export function deleteAccount(): Promise<SettingsResult> {
  return call("/api/me", { method: "DELETE" });
}
