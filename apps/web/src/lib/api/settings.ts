import type { AvatarResponse, UserProfile } from "@juno/shared";

import { callApi, jsonInit, type ApiCallResult } from "@/lib/api/client-fetch";
import type { ProfileFormInput } from "@/lib/profile-schemas";

// Edit profile (#98, #202): the routes of docs/api/profile_routes.md, called
// from the browser with the session cookie.
//   PATCH  /api/me/profile   updateProfile   (#41)
//   PUT    /api/me/avatar    uploadAvatar    (#42, multipart, field "avatar")
//   DELETE /api/me/avatar    removeAvatar    (#42)
//   PUT    /api/me/password  changePassword  (#173)
//   POST   /api/me/link-42   startLink42     (#128, #259)
//   DELETE /api/me           deleteAccount   (#167)
// The calls and their errors: client-fetch.ts.

export type SettingsResult<T = undefined> = ApiCallResult<T>;

// An empty bio is saved as "no bio" (null), as the profile page expects.
export function updateProfile(input: ProfileFormInput): Promise<SettingsResult<UserProfile>> {
  return callApi("/api/me/profile", jsonInit("PATCH", { ...input, bio: input.bio || null }));
}

export function uploadAvatar(file: File): Promise<SettingsResult<AvatarResponse>> {
  const form = new FormData();
  form.append("avatar", file);
  return callApi("/api/me/avatar", { method: "PUT", body: form });
}

export function removeAvatar(): Promise<SettingsResult<AvatarResponse>> {
  return callApi("/api/me/avatar", { method: "DELETE" });
}

export function changePassword(currentPassword: string, newPassword: string): Promise<SettingsResult> {
  return callApi("/api/me/password", jsonInit("PUT", { currentPassword, newPassword }));
}

// Checks the password, then answers the 42 login page to open ({ url }).
// 42 comes back to /settings/profile (with ?error= if the link failed).
export function startLink42(currentPassword: string): Promise<SettingsResult<{ url: string }>> {
  return callApi("/api/me/link-42", jsonInit("POST", { currentPassword }));
}

export function deleteAccount(): Promise<SettingsResult> {
  return callApi("/api/me", { method: "DELETE" });
}
