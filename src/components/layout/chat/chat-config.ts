import type { ChatWidgetConfig } from "@/components/layout/chat/librechat-widget";
import { apiGet } from "@/lib/api/core";

interface RuntimeWidgets {
  widgets: {
    id: string;
    name: string;
    http_url: string | null;
    https_url: string | null;
    public_id: string | null;
    personal?: boolean;
  }[];
  default_id: string | null;
  /** Absent from a core-service older than this feature; adding is then off. */
  personal?: { available: boolean; limit: number };
}

/**
 * Server only: the chats this user may open (org-wide, their groups' and the
 * ones they added) and the one to start on. `widgets` may be empty: the panel then offers to
 * add the first. Null when the read failed — it says the assistant is not configured instead.
 */
export async function readChatWidgetConfig(): Promise<ChatWidgetConfig | null> {
  const result = await apiGet<RuntimeWidgets>("/chat-widget/runtime");
  if (!result.ok) return null;

  const widgets = result.data.widgets.flatMap((widget) =>
    widget.public_id
      ? [
          {
            id: widget.id,
            name: widget.name,
            httpUrl: widget.http_url,
            httpsUrl: widget.https_url,
            publicId: widget.public_id,
            personal: widget.personal ?? false,
          },
        ]
      : [],
  );
  const canAddOwn = result.data.personal?.available ?? false;
  if (!widgets.length && !canAddOwn) return null;
  return {
    widgets,
    defaultId: result.data.default_id,
    canAddOwn,
    ownLimit: result.data.personal?.limit ?? 0,
  };
}
