"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Tooltip } from "antd";
import {
  DoubleRightOutlined,
  FullscreenExitOutlined,
  FullscreenOutlined,
  PlusOutlined,
  RobotOutlined,
} from "@ant-design/icons";
import { ChatMenu, type ChatMenuView } from "@/components/layout/chat/chat-menu";
import {
  LibreChatWidget,
  type ChatWidgetConfig,
} from "@/components/layout/chat/librechat-widget";
import type { ChatDockMode } from "@/components/layout/chat/use-chat-dock";
import { useChatWidgetChoice } from "@/components/layout/chat/use-chat-widget-choice";
import { messages } from "@/lib/messages";

/**
 * The frame around the AI chat widget: title bar plus widget. How wide it is,
 * and whether it is a split pane or a drawer, is the shell's decision.
 * `widget` is null when the chats could not be read; otherwise the title opens
 * the menu that switches chats and manages the user's own.
 */
export function ChatPanel({
  widget,
  mode,
  canExpand,
  onClose,
  onExpand,
  onDock,
}: {
  widget: ChatWidgetConfig | null;
  mode: ChatDockMode;
  /** False in the mobile drawer, which is already full screen. */
  canExpand: boolean;
  onClose: () => void;
  onExpand: () => void;
  onDock: () => void;
}) {
  const expanded = mode === "expanded";
  const [chosen, choose] = useChatWidgetChoice(widget);
  const [menu, setMenu] = useState<ChatMenuView>(null);
  // The drawer cannot expand: it is the mobile layout, where controls grow to 44 px.
  const touch = !canExpand;
  const options = widget?.widgets;

  // A chat just added is not in `options` until the page data is read again.
  // Choosing it earlier would open the default chat for that moment.
  const waitingFor = useRef<string | null>(null);
  useEffect(() => {
    const id = waitingFor.current;
    if (!id || !options?.some((option) => option.id === id)) return;
    waitingFor.current = null;
    choose(id);
  }, [options, choose]);

  return (
    <section className="flex h-full flex-col border-l border-[var(--app-border-soft)] bg-white">
      <div
        className={`flex shrink-0 items-center justify-between gap-2 border-b border-[var(--app-border-soft)] px-3 ${touch ? "h-12" : "h-10"}`}
      >
        {widget ? (
          <ChatMenu
            config={widget}
            chosen={chosen}
            view={menu}
            touch={touch}
            onView={setMenu}
            onChoose={choose}
            onSaved={(id) => {
              waitingFor.current = id;
            }}
          />
        ) : (
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <RobotOutlined className="text-[var(--app-primary)]" />
            <span className="truncate">{messages.chat.title}</span>
          </span>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {canExpand && (
            <Tooltip title={expanded ? messages.chat.dock : messages.chat.expand}>
              <Button
                type="text"
                size="small"
                icon={expanded ? <FullscreenExitOutlined /> : <FullscreenOutlined />}
                aria-label={expanded ? messages.chat.dock : messages.chat.expand}
                onClick={expanded ? onDock : onExpand}
              />
            </Tooltip>
          )}
          <Tooltip title={messages.chat.collapseHint}>
            <Button
              type="text"
              size={touch ? "large" : "small"}
              icon={<DoubleRightOutlined />}
              iconPlacement="end"
              aria-label={messages.chat.collapseHint}
              onClick={onClose}
            >
              {messages.chat.collapse}
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* min-h-0 so a widget that scrolls itself can, instead of stretching. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        {chosen ? (
          // Keyed so switching chats remounts: a new script, a new iframe.
          <LibreChatWidget
            key={`${chosen.id}:${chosen.publicId}`}
            widget={chosen}
            onEdit={
              chosen.personal
                ? () => setMenu({ step: "form", editing: chosen })
                : undefined
            }
          />
        ) : widget ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
            <p className="m-0 font-semibold">{messages.chat.mine.emptyTitle}</p>
            <p className="m-0 text-[13px] text-[var(--app-text-secondary)]">
              {messages.chat.mine.emptyHint}
            </p>
            <Button
              type="primary"
              className={touch ? "h-11!" : undefined}
              icon={<PlusOutlined />}
              onClick={() => setMenu({ step: "form", editing: null })}
            >
              {messages.chat.mine.add}
            </Button>
          </div>
        ) : (
          <p className="p-4 text-[var(--app-text-muted)]">
            {messages.chat.notConfigured}
          </p>
        )}
        {/* A click inside the chat's iframe never reaches this page, so while the
            menu is open this takes the click that closes it. */}
        {menu && <div aria-hidden className="absolute inset-0" />}
      </div>
    </section>
  );
}
