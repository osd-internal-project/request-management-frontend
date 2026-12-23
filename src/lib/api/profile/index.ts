/**
 * โปรไฟล์ของฉัน — the signed-in person's own profile
 *
 * Database: users (phone, extension), user_avatars
 * Services: user-service — `/users/me`
 *           core-service — `/profile/avatar`, `/profile/avatar/image`
 *
 * Every route acts on the caller's own row; none takes a user id.
 */

import { appApi, type ClientResult } from "../client";

/** `GET /users/me` — the caller's own `users` row, the fields the profile shows. */
export interface MyProfile {
  id: string;
  username: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  extension: string | null;
  position: string | null;
  employeeId: string | null;
  startWork: string | null;
  lastLoginAt: string | null;
}

/** A field left out is untouched; an empty string clears it. */
export interface MyProfilePayload {
  phone?: string;
  extension?: string;
}

/** `updated_at` is the picture's version, or null when there is none. */
export interface AvatarStatus {
  updated_at: string | null;
}

/** The version in the URL is what lets the browser keep the picture until it changes. */
export function avatarImageUrl(version: string): string {
  return `/api/app/profile/avatar/image?v=${encodeURIComponent(version)}`;
}

export async function updateMyProfile(
  payload: MyProfilePayload,
): Promise<ClientResult<MyProfile>> {
  return appApi<MyProfile>("users/me", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function getAvatarStatus(): Promise<ClientResult<AvatarStatus>> {
  return appApi<AvatarStatus>("profile/avatar");
}

export async function saveAvatar(
  picture: Blob,
): Promise<ClientResult<AvatarStatus>> {
  const form = new FormData();
  form.append("file", picture, "avatar.jpg");
  return appApi<AvatarStatus>("profile/avatar", { method: "PUT", body: form });
}

export async function removeAvatar(): Promise<ClientResult<void>> {
  return appApi<void>("profile/avatar", { method: "DELETE" });
}
