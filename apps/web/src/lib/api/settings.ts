import { FORM_ERROR_KEY } from "@juno/shared";

import type { ProfileFormInput } from "@/lib/profile-schemas";

// Edit profile (#98), as in docs/api/profile_routes.md. Called from the browser.
//
// TODO: call the routes instead of the mocks when they exist:
//   PATCH  /api/me/profile   updateProfile   (#41)
//   PUT    /api/me/avatar    uploadAvatar    (#42, multipart, field "avatar")
//   DELETE /api/me/avatar    removeAvatar    (#42)
//   PUT    /api/me/password  changePassword  (#173)
//   DELETE /api/me           deleteAccount   (#167)
// Until then nothing is stored: the page says saved, but a reload shows the
// old values.

export type SettingsResult = { ok: true } | { ok: false; errors: Record<string, string> };

const MOCK_DELAY_MS = 500;
const wait = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS));

// Same answer as the real routes for the cases the form cannot check itself.
const TAKEN_USERNAMES = ["admin", "juno"];

export async function updateProfile(input: ProfileFormInput): Promise<SettingsResult> {
  await wait();
  if (TAKEN_USERNAMES.includes(input.username)) {
    return { ok: false, errors: { username: "Username already taken" } };
  }
  return { ok: true };
}

export async function uploadAvatar(file: File): Promise<SettingsResult> {
  void file;
  await wait();
  return { ok: true };
}

export async function removeAvatar(): Promise<SettingsResult> {
  await wait();
  return { ok: true };
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<SettingsResult> {
  void newPassword;
  await wait();
  // Lets the "wrong current password" message be tried.
  if (currentPassword === "wrong-password") {
    return { ok: false, errors: { currentPassword: "Current password is incorrect" } };
  }
  return { ok: true };
}

export async function deleteAccount(): Promise<SettingsResult> {
  await wait();
  return { ok: false, errors: { [FORM_ERROR_KEY]: "Deleting an account is not available yet" } };
}
