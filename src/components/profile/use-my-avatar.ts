"use client";

import { useEffect, useState } from "react";
import { avatarImageUrl, getAvatarStatus } from "@/lib/api/profile";

const AVATAR_CHANGED = "profile:avatar-changed";

/**
 * Tells every mounted avatar that the picture changed. The header's avatar
 * lives in the shell, which a page cannot reach through props or a refresh.
 */
export function announceAvatar(version: string | null): void {
  window.dispatchEvent(new CustomEvent(AVATAR_CHANGED, { detail: version }));
}

/**
 * The signed-in person's picture URL, or undefined while there is none.
 * `initial` is the version the server already read, when the caller has one.
 */
export function useMyAvatarUrl(initial?: string | null): string | undefined {
  const [version, setVersion] = useState<string | null>(initial ?? null);

  useEffect(() => {
    let alive = true;
    if (initial === undefined) {
      void getAvatarStatus().then((result) => {
        if (alive && result.ok) setVersion(result.data.updated_at);
      });
    }
    const onChange = (event: Event) =>
      setVersion((event as CustomEvent<string | null>).detail);
    window.addEventListener(AVATAR_CHANGED, onChange);
    return () => {
      alive = false;
      window.removeEventListener(AVATAR_CHANGED, onChange);
    };
  }, [initial]);

  return version ? avatarImageUrl(version) : undefined;
}
