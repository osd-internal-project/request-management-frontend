"use client";

import { useState } from "react";
import { App, Button, Dropdown, Input, Popover } from "antd";
import {
  CheckOutlined,
  DownOutlined,
  EllipsisOutlined,
  PlusOutlined,
  RobotOutlined,
  UpOutlined,
} from "@ant-design/icons";
import { useRouter } from "next/navigation";
import type {
  ChatWidgetConfig,
  ChatWidgetOption,
} from "@/components/layout/chat/librechat-widget";
import { useFieldErrors } from "@/components/requests/use-field-errors";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";

const m = messages.chat.mine;

/** What the box under the chat's name shows; null = closed. */
export type ChatMenuView =
  | { step: "list" }
  | { step: "form"; editing: ChatWidgetOption | null }
  | { step: "delete"; target: ChatWidgetOption }
  | null;

/**
 * The panel's title: the open chat's name, which opens the list of chats. The
 * same box turns into the add/edit form or the delete question, so nothing
 * covers the page the user is working on.
 */
export function ChatMenu({
  config,
  chosen,
  view,
  touch,
  onView,
  onChoose,
  onSaved,
}: {
  config: ChatWidgetConfig;
  /** Null while there is no chat at all. */
  chosen: ChatWidgetOption | null;
  view: ChatMenuView;
  /** The mobile drawer: every control is at least 44 px tall. */
  touch: boolean;
  onView: (view: ChatMenuView) => void;
  onChoose: (id: string) => void;
  /** The id just saved — the list has it only after the page data is read again. */
  onSaved: (id: string) => void;
}) {
  const open = view !== null;

  return (
    <Popover
      trigger="click"
      placement="bottomLeft"
      arrow={false}
      open={open}
      onOpenChange={(next) => onView(next ? { step: "list" } : null)}
      styles={{ container: { padding: 0 } }}
      content={
        <div className="w-[300px] max-w-[calc(100vw-32px)]">
          {view?.step === "list" && (
            <ChatList
              config={config}
              chosen={chosen}
              touch={touch}
              onView={onView}
              onChoose={(id) => {
                onChoose(id);
                onView(null);
              }}
            />
          )}
          {view?.step === "form" && (
            <ChatForm
              key={view.editing?.id ?? "new"}
              editing={view.editing}
              touch={touch}
              onCancel={() => onView(chosen ? { step: "list" } : null)}
              onSaved={(id) => {
                onView(null);
                onSaved(id);
              }}
            />
          )}
          {view?.step === "delete" && (
            <DeleteQuestion
              target={view.target}
              touch={touch}
              onCancel={() => onView({ step: "list" })}
              onDeleted={() => onView(null)}
            />
          )}
        </div>
      }
    >
      <button
        type="button"
        title={messages.chat.pick}
        className={`-ml-2 flex min-w-0 cursor-pointer items-center gap-2 rounded-md border-0 px-2 font-medium text-[var(--app-text)] ${
          touch ? "h-11" : "h-7"
        } ${open ? "bg-[var(--app-primary-soft)]" : "bg-transparent hover:bg-[var(--app-primary-pale)]"}`}
      >
        {/* antd resets the colour of its icons, so the wrapper carries it. */}
        <span className="text-[var(--app-primary)]">
          <RobotOutlined />
        </span>
        <span className="truncate">{chosen?.name ?? messages.chat.title}</span>
        <span className="text-[11px] text-[var(--app-text-secondary)]">
          {open ? <UpOutlined /> : <DownOutlined />}
        </span>
      </button>
    </Popover>
  );
}

function ChatList({
  config,
  chosen,
  touch,
  onView,
  onChoose,
}: {
  config: ChatWidgetConfig;
  chosen: ChatWidgetOption | null;
  touch: boolean;
  onView: (view: ChatMenuView) => void;
  onChoose: (id: string) => void;
}) {
  const own = config.widgets.filter((widget) => widget.personal);
  const groups = [
    { title: m.companyGroup, items: config.widgets.filter((widget) => !widget.personal) },
    { title: m.myGroup, items: own },
  ].filter((group) => group.items.length > 0);
  const row = touch ? "h-11" : "h-9";
  const blocked = !config.canAddOwn
    ? m.noAddress
    : own.length >= config.ownLimit
      ? m.limit(config.ownLimit)
      : null;

  return (
    <div className="p-1">
      <div className="max-h-[60vh] overflow-y-auto">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <p className="m-0 px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--app-text-secondary)]">
              {group.title}
            </p>
            {group.items.map((item) => {
              const selected = item.id === chosen?.id;
              return (
                <div
                  key={item.id}
                  className={`flex items-center rounded-md ${
                    selected
                      ? "bg-[var(--app-primary-soft)]"
                      : "hover:bg-[var(--app-primary-pale)]"
                  }`}
                >
                  <button
                    type="button"
                    title={item.name}
                    aria-current={selected || undefined}
                    onClick={() => onChoose(item.id)}
                    className={`flex min-w-0 flex-1 cursor-pointer items-center gap-2 border-0 bg-transparent pr-1 pl-2.5 text-left text-[var(--app-text)] ${row} ${
                      selected ? "font-medium" : ""
                    }`}
                  >
                    <span
                      className={
                        selected ? "text-[var(--app-primary)]" : "invisible"
                      }
                    >
                      <CheckOutlined />
                    </span>
                    <span className="truncate">{item.name}</span>
                  </button>
                  {item.personal && (
                    <Dropdown
                      trigger={["click"]}
                      placement="bottomRight"
                      menu={{
                        items: [
                          {
                            key: "edit",
                            className: touch ? "h-11!" : undefined,
                            label: m.editAction,
                            onClick: () => onView({ step: "form", editing: item }),
                          },
                          {
                            key: "delete",
                            className: touch ? "h-11!" : undefined,
                            danger: true,
                            label: m.deleteAction,
                            onClick: () => onView({ step: "delete", target: item }),
                          },
                        ],
                      }}
                    >
                      <button
                        type="button"
                        aria-label={m.more(item.name)}
                        className={`grid shrink-0 cursor-pointer place-items-center border-0 bg-transparent text-base text-[var(--app-text-secondary)] hover:text-[var(--app-primary)] ${row} ${
                          touch ? "w-11" : "w-9"
                        }`}
                      >
                        <EllipsisOutlined />
                      </button>
                    </Dropdown>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </div>
      <div
        className={
          groups.length ? "mt-1 border-t border-[var(--app-border-soft)] pt-1" : ""
        }
      >
        <button
          type="button"
          disabled={blocked !== null}
          onClick={() => onView({ step: "form", editing: null })}
          className={`flex w-full items-center gap-2 rounded-md border-0 bg-transparent px-2.5 font-medium ${row} ${
            blocked
              ? "cursor-not-allowed text-[var(--app-text-muted)]"
              : "cursor-pointer text-[var(--app-primary)] hover:bg-[var(--app-primary-pale)]"
          }`}
        >
          <PlusOutlined />
          {m.add}
        </button>
        {blocked && (
          <p className="m-0 px-2.5 pb-2 text-xs text-[var(--app-text-secondary)]">
            {blocked}
          </p>
        )}
      </div>
    </div>
  );
}

const FIELDS = ["name", "public_id"];

function ChatForm({
  editing,
  touch,
  onCancel,
  onSaved,
}: {
  editing: ChatWidgetOption | null;
  touch: boolean;
  onCancel: () => void;
  onSaved: (id: string) => void;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [problems, setRoot] = useFieldErrors((key) => FIELDS.includes(key));
  const [name, setName] = useState(editing?.name ?? "");
  const [publicId, setPublicId] = useState(editing?.publicId ?? "");
  const [saving, setSaving] = useState(false);
  const control = touch ? "h-11!" : undefined;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    // The backend holds every rule and names each wrong field in one answer.
    const result = await appApi<{ id: string }>(
      editing ? `chat-widget/mine/${editing.id}` : "chat-widget/mine",
      {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify({ name, public_id: publicId }),
      },
    );
    setSaving(false);
    if (!result.ok) return problems.show(result);
    message.success(m.saved);
    onSaved(result.data.id);
    router.refresh();
  }

  return (
    <form
      ref={setRoot}
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-3 px-4 pt-3.5 pb-4"
    >
      <h2 className="m-0 text-[15px] font-semibold">{editing ? m.edit : m.add}</h2>
      <Field label={m.name} error={problems.errors.name}>
        <Input
          autoFocus
          className={control}
          maxLength={100}
          value={name}
          status={problems.errors.name ? "error" : undefined}
          onChange={(event) => {
            setName(event.target.value);
            problems.clearField("name");
          }}
        />
      </Field>
      <Field label={m.publicId} error={problems.errors.public_id}>
        <Input
          className={control}
          maxLength={100}
          autoComplete="off"
          placeholder={m.publicIdPlaceholder}
          value={publicId}
          status={problems.errors.public_id ? "error" : undefined}
          onChange={(event) => {
            setPublicId(event.target.value);
            problems.clearField("public_id");
          }}
        />
      </Field>
      <p className="m-0 text-xs text-[var(--app-text-secondary)]">{m.contextNote}</p>
      <div className="flex justify-end gap-2">
        <Button className={control} onClick={onCancel}>
          {m.cancel}
        </Button>
        <Button
          className={control}
          type="primary"
          htmlType="submit"
          loading={saving}
        >
          {m.save}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label
      data-field-error={error ? "" : undefined}
      className="flex flex-col gap-1 text-[13px] text-[var(--app-text-secondary)]"
    >
      {label}
      {children}
      {error && <span className="text-xs text-[var(--app-danger)]">{error}</span>}
    </label>
  );
}

function DeleteQuestion({
  target,
  touch,
  onCancel,
  onDeleted,
}: {
  target: ChatWidgetOption;
  touch: boolean;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const control = touch ? "h-11!" : undefined;

  async function remove() {
    setDeleting(true);
    const result = await appApi<void>(`chat-widget/mine/${target.id}`, {
      method: "DELETE",
    });
    setDeleting(false);
    if (!result.ok) {
      message.error(result.message);
      return;
    }
    message.success(m.deleted);
    onDeleted();
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-2 px-4 pt-3.5 pb-4">
      <p className="m-0 font-semibold [overflow-wrap:anywhere]">
        {m.deleteTitle(target.name)}
      </p>
      <p className="m-0 text-[13px] text-[var(--app-text-secondary)]">{m.deleteNote}</p>
      <div className="mt-1.5 flex justify-end gap-2">
        <Button className={control} onClick={onCancel}>
          {m.cancel}
        </Button>
        <Button
          className={control}
          type="primary"
          danger
          loading={deleting}
          onClick={() => void remove()}
        >
          {m.deleteAction}
        </Button>
      </div>
    </div>
  );
}
