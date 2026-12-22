"use client";

import { Button, Modal } from "antd";
import { useEffect, useRef, useState } from "react";
import { signOutChatWidget } from "@/components/layout/chat/librechat-widget";
import { messages } from "@/lib/messages";
import { SESSION_EXPIRED_PATH } from "@/lib/routes";

/**
 * Events that count as the user still being here.
 *
 * Listened for in the capture phase: the shell scrolls inside its content
 * pane, not the window, and `scroll` does not bubble — so the old window-level
 * listener never saw the scrolling people do most. `pointermove` is here
 * because reading a long request means moving the mouse without clicking.
 */
const ACTIVITY_EVENTS = [
  "pointerdown",
  "pointermove",
  "keydown",
  "wheel",
  "scroll",
  "touchstart",
  "focusin",
] as const;

/**
 * Last activity, shared by every tab of this app in the browser.
 *
 * Each tab runs its own keeper, and one idle tab signing out ends the session
 * for all of them — so a person working in tab A was logged out by a tab B
 * they had left open in the background. Every tab now writes here and reads
 * the newest stamp before deciding it is idle.
 */
const ACTIVITY_STORAGE_KEY = "rm.session.lastActivity";

/** `pointermove` fires constantly; the shared stamp needs no finer grain. */
const SHARE_EVERY_MS = 5_000;

/** How often idleness is checked while no warning is showing. */
const CHECK_EVERY_MS = 15_000;

/** How long before the timeout the warning appears. */
const WARNING_SECONDS = 120;

/** Retry delay when renewal failed for a reason other than expiry. */
const RETRY_AFTER_SECONDS = 30;

function readSharedActivity(): number {
  try {
    return Number(window.localStorage.getItem(ACTIVITY_STORAGE_KEY)) || 0;
  } catch {
    // Storage blocked (privacy mode, policy): this tab falls back to its own.
    return 0;
  }
}

function writeSharedActivity(at: number): void {
  try {
    window.localStorage.setItem(ACTIVITY_STORAGE_KEY, String(at));
  } catch {
    // Same as above — losing the shared stamp only loses the cross-tab view.
  }
}

/**
 * Keeps a session alive while it is being used, and ends it when it is not
 * (AUTH-02).
 *
 * Mounted once in the authenticated layout. It renews the tokens every few
 * minutes so the user never meets an expired token mid-task, warns
 * `WARNING_SECONDS` before the idle timeout, and sends the browser to logout
 * once the timeout passes with no activity in any tab.
 *
 * The cookies are capped at the same idle window server-side, so this component
 * is the courteous half of the mechanism, not the enforcing one. A browser that
 * throttles background timers, or a laptop that slept, simply arrives at the
 * next navigation with expired cookies and is bounced by the proxy, which is
 * the same outcome by a slower road.
 */
export function SessionKeeper({
  idleTimeoutSeconds,
  refreshIntervalSeconds,
}: {
  idleTimeoutSeconds: number;
  refreshIntervalSeconds: number;
}) {
  // A ref, not state: this is written on every pointer move, and re-rendering
  // the whole shell for a mouse movement would be absurd. Seeded in the effect
  // rather than here — reading the clock during render is not pure.
  const lastActivityRef = useRef(0);

  /**
   * While the warning is open, passing activity is ignored: moving the mouse
   * towards "ออกจากระบบ" must not dismiss the dialog under the cursor. Only
   * "ใช้งานต่อ" — or activity in another tab — closes it.
   */
  const warningOpenRef = useRef(false);

  // The dialog's buttons reach into the effect through these.
  const keepWorkingRef = useRef<() => void>(() => {});
  const logOutRef = useRef<() => void>(() => {});

  /** Seconds until the timeout while the warning shows; null otherwise. */
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    const idleMs = idleTimeoutSeconds * 1000;
    // A timeout configured shorter than four minutes still leaves half of it
    // unwarned, rather than a warning that is open from the first second.
    const warningMs = Math.min(WARNING_SECONDS * 1000, idleMs / 2);

    let stopped = false;
    let lastShared = 0;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let checkTimer: ReturnType<typeof setTimeout> | undefined;

    /**
     * When focus moved into an iframe (the AI chat, a Metabase dashboard).
     * Typing and scrolling there never reach this window, so focus in a frame
     * of a visible page counts as activity — for one idle window at most, so
     * a chat left focused on an unattended desk still times out (at twice the
     * usual length, after the warning).
     */
    let frameFocusSince: number | null = null;

    const recordActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastShared >= SHARE_EVERY_MS) {
        lastShared = now;
        writeSharedActivity(now);
      }
    };

    const onActivity = () => {
      if (!warningOpenRef.current) recordActivity();
    };

    const lastActivity = () =>
      Math.max(lastActivityRef.current, readSharedActivity());

    const clearTimers = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      if (checkTimer) clearTimeout(checkTimer);
    };

    const expire = async () => {
      if (stopped) return;
      stopped = true;
      clearTimers();
      await signOutChatWidget();
      // A full navigation, not `router.push`: logout has to leave the SPA and
      // pass through Keycloak's end-session endpoint (AUTH-03).
      window.location.href = SESSION_EXPIRED_PATH;
    };

    const noticeFocusedFrame = () => {
      const inFrame =
        document.visibilityState === "visible" &&
        document.activeElement instanceof HTMLIFrameElement;

      if (!inFrame) {
        frameFocusSince = null;
        return;
      }

      const now = Date.now();
      frameFocusSince ??= now;
      if (now - frameFocusSince < idleMs) onActivity();
    };

    /** Shows, updates or hides the warning, and expires at the deadline. */
    const check = () => {
      if (stopped) return;
      noticeFocusedFrame();

      const remaining = lastActivity() + idleMs - Date.now();
      if (remaining <= 0) {
        void expire();
        return;
      }

      const warn = remaining <= warningMs;
      warningOpenRef.current = warn;
      setSecondsLeft(warn ? Math.ceil(remaining / 1000) : null);

      // Every second near the deadline, so the countdown reads true and the
      // logout lands on time; every fifteen seconds otherwise.
      checkTimer = setTimeout(
        check,
        remaining <= warningMs + CHECK_EVERY_MS ? 1000 : CHECK_EVERY_MS,
      );
    };

    /**
     * `setTimeout` rescheduled each round rather than `setInterval`, because
     * the delay is not fixed: a realm configured with a token life shorter
     * than the refresh interval would otherwise let the cookie die between
     * ticks, and every navigation would detour through the proxy's renewal.
     */
    const scheduleRefresh = (seconds: number) => {
      if (stopped) return;
      refreshTimer = setTimeout(tick, seconds * 1000);
    };

    const tick = async () => {
      if (stopped) return;

      // Idle: let the timeout run out rather than keep the session alive.
      // `check` ends it; renewal resumes if another tab shows activity first.
      if (Date.now() - lastActivity() >= idleMs) {
        scheduleRefresh(refreshIntervalSeconds);
        return;
      }

      let response: Response;
      try {
        response = await fetch("/api/auth/refresh", { method: "POST" });
      } catch {
        // Offline or the BFF is down. Ending the session here would log out
        // anyone who walked through a tunnel, so we keep the existing tokens
        // and try again — the cookie's own expiry remains the backstop.
        scheduleRefresh(Math.min(RETRY_AFTER_SECONDS, refreshIntervalSeconds));
        return;
      }

      // 401 is the only answer that means the session is over. 503 is the BFF
      // saying the backend or Keycloak did not answer — retry, as above.
      if (response.status === 401) {
        void expire();
        return;
      }
      if (!response.ok) {
        scheduleRefresh(Math.min(RETRY_AFTER_SECONDS, refreshIntervalSeconds));
        return;
      }

      const body = (await response.json().catch(() => ({}))) as {
        expires_in?: number;
      };

      // Renew at 80% of the token's real life when that is sooner than the
      // configured interval, so the cookie is never allowed to lapse first.
      const safeInterval = body.expires_in
        ? Math.min(refreshIntervalSeconds, body.expires_in * 0.8)
        : refreshIntervalSeconds;

      scheduleRefresh(safeInterval);
    };

    keepWorkingRef.current = () => {
      warningOpenRef.current = false;
      recordActivity();
      // Written now, not on the next throttle tick: the other tabs are
      // counting down to the same deadline.
      lastShared = lastActivityRef.current;
      writeSharedActivity(lastShared);
      setSecondsLeft(null);
    };
    logOutRef.current = () => {
      void expire();
    };

    // Coming back to a backgrounded tab is activity; leaving it is not.
    const onVisibility = () => {
      if (document.visibilityState === "visible") onActivity();
    };

    // Mounting counts as activity: the user just navigated here.
    recordActivity();

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, onActivity, {
        passive: true,
        capture: true,
      });
    }
    document.addEventListener("visibilitychange", onVisibility);

    scheduleRefresh(refreshIntervalSeconds);
    checkTimer = setTimeout(check, CHECK_EVERY_MS);

    return () => {
      stopped = true;
      clearTimers();
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, onActivity, { capture: true });
      }
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [idleTimeoutSeconds, refreshIntervalSeconds]);

  return (
    <Modal
      open={secondsLeft !== null}
      title={messages.session.idleWarningTitle(secondsLeft ?? 0)}
      closable={false}
      mask={{ closable: false }}
      keyboard={false}
      footer={[
        <Button key="log-out" onClick={() => logOutRef.current()}>
          {messages.session.logOutNow}
        </Button>,
        <Button
          key="keep-working"
          type="primary"
          onClick={() => keepWorkingRef.current()}
        >
          {messages.session.keepWorking}
        </Button>,
      ]}
    >
      {messages.session.idleWarningBody(Math.round(idleTimeoutSeconds / 60))}
    </Modal>
  );
}
