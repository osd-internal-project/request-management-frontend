"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "antd";
import {
  attachChatWidget,
  clearChatContext,
  detachChatWidget,
} from "@/components/layout/chat/chat-context";
import { messages } from "@/lib/messages";

export interface ChatWidgetOption {
  id: string;
  name: string;
  /** LibreChat origin for http pages; an https one also serves them. */
  httpUrl: string | null;
  /** LibreChat origin for https pages — an http script there is mixed content. */
  httpsUrl: string | null;
  publicId: string;
  /** Added by this user, who alone sees it and may edit or delete it. */
  personal: boolean;
}

/** The chats this user may open and the one the panel starts on. */
export interface ChatWidgetConfig {
  widgets: ChatWidgetOption[];
  defaultId: string | null;
  /** False while the company has no default chat to take the address from. */
  canAddOwn: boolean;
  ownLimit: number;
}

const SSO_LOGOUT_EVENT = "librechat-widget:sso-logout";
const AVAILABLE_EVENT = "librechat-widget:available";
const ERROR_EVENT = "librechat-widget:error";
const STORAGE_PREFIX = "librechat-widget:";

/** Long enough for an open widget's iframe to receive the logout message. */
const LOGOUT_GRACE_MS = 200;

/** Without the script's `available` event by then, the panel says the chat did not open. */
const LOAD_TIMEOUT_MS = 20_000;

type WidgetOrigin = { origin: string } | { problem: string };

/**
 * The LibreChat origin this page loads, or why it cannot. The env once pointed
 * at the app's own domain and the script request hit our login redirect.
 */
function resolveWidgetOrigin(
  widget: ChatWidgetOption,
  pageOrigin: string,
): WidgetOrigin {
  const securePage = pageOrigin.startsWith("https:");
  // An https page with only an http URL still tries it, as before the DB settings:
  // the browser decides on mixed content (labs allows it per site), and a block lands in `loadFailed`.
  const url = securePage
    ? (widget.httpsUrl ?? widget.httpUrl)
    : (widget.httpUrl ?? widget.httpsUrl);
  if (!url) return { problem: messages.chat.notConfigured };
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return { problem: messages.chat.invalidUrl };
  }
  if (origin === "null") return { problem: messages.chat.invalidUrl };
  if (origin === pageOrigin) return { problem: messages.chat.selfOrigin };
  return { origin };
}

const subscribeNever = () => () => {};

/** v1.js keeps its token in the host's localStorage; clear it even with the panel closed. */
function clearStoredWidgetTokens() {
  try {
    const keys = Object.keys(window.localStorage);
    for (const key of keys) {
      if (key.startsWith(STORAGE_PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // Blocked storage — the script could not have stored anything either.
  }
}

/** The instance v1.js just registered — read while its `available` event is dispatching. */
function announcedWidget(publicId: string): unknown {
  const widgets: unknown = Reflect.get(window, "LibreChatWidgets");
  if (typeof widgets !== "object" || widgets === null) return null;
  return Reflect.get(widgets, publicId);
}

/** Cancels an instance's bootstrap and removes its iframe. */
function destroyWidget(widget: unknown) {
  if (typeof widget !== "object" || widget === null) return;
  const destroy: unknown = Reflect.get(widget, "destroy");
  if (typeof destroy === "function") Reflect.apply(destroy, widget, []);
}

/**
 * Tells every mounted widget to revoke its session, then resolves once the
 * message has had time to land. Await it before navigating to logout.
 */
export function signOutChatWidget() {
  clearChatContext();
  window.dispatchEvent(new Event(SSO_LOGOUT_EVENT));
  clearStoredWidgetTokens();
  return new Promise<void>((resolve) => setTimeout(resolve, LOGOUT_GRACE_MS));
}

/**
 * The aiyara LibreChat widget in inline mode, following the vendor's React
 * snippet. The script appends its iframe inside our container.
 */
export function LibreChatWidget({
  widget,
  onEdit,
}: {
  widget: ChatWidgetOption;
  /** Only for the user's own chat: opens its form, where a wrong id is fixed. */
  onEdit?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  /** Counts "try again", so the effect loads the script anew. */
  const [attempt, setAttempt] = useState(0);
  // ChatPanel can be mounted twice (split pane + drawer), so the target id
  // must be unique; useId's punctuation is not a valid CSS selector.
  const targetId = `librechat-widget-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const containerRef = useRef<HTMLDivElement>(null);
  // Null during SSR and hydration, where there is no page origin to compare with.
  const pageOrigin = useSyncExternalStore(
    subscribeNever,
    () => window.location.origin,
    () => null,
  );
  const target = pageOrigin ? resolveWidgetOrigin(widget, pageOrigin) : null;
  const origin = target && "origin" in target ? target.origin : null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !origin) return;

    const instanceSelector = `[data-librechat-widget-instance="${widget.publicId}"]`;

    const script = document.createElement("script");
    script.src = `${origin}/widget/v1.js`;
    script.dataset.publicId = widget.publicId;
    script.dataset.mode = "inline";
    script.dataset.target = `#${targetId}`;
    script.dataset.height = "100%";
    script.async = true;
    document.body.appendChild(script);

    const onLogout = () => {
      container.querySelectorAll<HTMLIFrameElement>(instanceSelector).forEach((frame) => {
        frame.contentWindow?.postMessage(
          { type: "librechat-widget:logout", publicId: widget.publicId },
          origin,
        );
      });
    };
    window.addEventListener(SSO_LOGOUT_EVENT, onLogout);

    // A removed script still runs once fetched (StrictMode remounts at once), so each
    // mount keeps its own instance and destroys one whose mount is already gone.
    let instance: unknown = null;
    let retired = false;
    const timer = window.setTimeout(() => setFailed(true), LOAD_TIMEOUT_MS);
    const stopListening = () => {
      window.clearTimeout(timer);
      document.removeEventListener(AVAILABLE_EVENT, onAvailable);
    };
    function onAvailable() {
      if (document.currentScript !== script) return;
      stopListening();
      const announced = announcedWidget(widget.publicId);
      if (retired) {
        destroyWidget(announced);
        return;
      }
      instance = announced;
      setFailed(false);
      attachChatWidget(announced);
    }
    document.addEventListener(AVAILABLE_EVENT, onAvailable);
    // Not tied to this mount's script: a StrictMode twin with the same publicId fails the same way.
    const onError = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail: unknown = event.detail;
      if (typeof detail !== "object" || detail === null) return;
      if (Reflect.get(detail, "publicId") !== widget.publicId) return;
      console.warn("[chat] widget failed to load", detail);
      window.clearTimeout(timer);
      setFailed(true);
    };
    document.addEventListener(ERROR_EVENT, onError);
    script.addEventListener("error", () => {
      stopListening();
      if (!retired) setFailed(true);
    });

    return () => {
      retired = true;
      window.clearTimeout(timer);
      if (instance) {
        detachChatWidget(instance);
        destroyWidget(instance);
      }
      window.removeEventListener(SSO_LOGOUT_EVENT, onLogout);
      document.removeEventListener(ERROR_EVENT, onError);
      script.remove();
      container.querySelectorAll(instanceSelector).forEach((frame) => frame.remove());
    };
  }, [origin, widget.publicId, targetId, attempt]);

  if (target && "problem" in target) {
    return <p className="p-4 text-[var(--app-text-muted)]">{target.problem}</p>;
  }
  return (
    <div className="relative h-full w-full">
      <div id={targetId} ref={containerRef} className="h-full w-full" />
      {failed && (
        <div
          role="alert"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white p-4 text-center"
        >
          <p className="m-0 font-semibold">{messages.chat.loadFailed}</p>
          {onEdit && (
            <p className="m-0 text-[13px] text-[var(--app-text-secondary)]">
              {messages.chat.loadFailedMine}
            </p>
          )}
          <p className="m-0 text-xs text-[var(--app-text-muted)]">
            {messages.chat.loadFailedHint}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              onClick={() => {
                setFailed(false);
                setAttempt((count) => count + 1);
              }}
            >
              {messages.common.retry}
            </Button>
            {onEdit && <Button onClick={onEdit}>{messages.chat.editPublicId}</Button>}
          </div>
        </div>
      )}
    </div>
  );
}
