"use client";

import { Button, Result } from "antd";
import { messages } from "@/lib/messages";

/**
 * The boundary above `pages/layout.tsx`, `phone` and `print`.
 *
 * `pages/error.tsx` cannot catch a failure in the layout of its own segment, so
 * before this file existed the only way out of an unreachable `/auth/me` was a
 * redirect to logout — which ended a perfectly good session on every backend
 * restart. `getSession` now throws `SessionUnavailableError` instead, and this
 * page keeps the user signed in and lets them retry (AUTH-02).
 *
 * `retry` (not `reset`) is this Next version's prop — see
 * node_modules/next/dist/docs, error.md.
 */
export default function AppError({ retry }: { retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <Result
        status="warning"
        title={messages.session.unavailableTitle}
        subTitle={messages.session.unavailableSubtitle}
        extra={
          <Button type="primary" onClick={() => retry()}>
            {messages.common.retry}
          </Button>
        }
      />
    </main>
  );
}
