"use client";

import { useRef, useState } from "react";
import { App, Button, Input, type InputRef } from "antd";
import { EditOutlined } from "@ant-design/icons";
import { updateMyProfile } from "@/lib/api/profile";
import { messages } from "@/lib/messages";
import { Ledger, LedgerRow, Panel, Section } from "./panel";

const mc = messages.profile.contact;

const PHONE = /^\+?[\d\s-]{9,17}$/;
const EXTENSION = /^\d{4}$/;

type Field = "phone" | "extension";
type Numbers = Record<Field, string>;

/**
 * ข้อมูลติดต่อ — the one part of the profile its owner edits. Editing turns the
 * two numbers into inputs; the email stays text because it is not theirs to change.
 */
export function ContactCard({
  initial,
  email,
}: {
  readonly initial: { phone: string | null; extension: string | null };
  readonly email: string | null;
}) {
  const { message } = App.useApp();
  const [saved, setSaved] = useState<Numbers>({
    phone: initial.phone ?? "",
    extension: initial.extension ?? "",
  });
  /** Null while viewing. */
  const [draft, setDraft] = useState<Numbers | null>(null);
  const [focusOn, setFocusOn] = useState<Field>("phone");
  const [invalid, setInvalid] = useState<Partial<Numbers>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputs = useRef<Partial<Record<Field, InputRef | null>>>({});
  const editButton = useRef<HTMLButtonElement>(null);

  function open(field: Field) {
    setFocusOn(field);
    setInvalid({});
    setFailure(null);
    setDraft({ ...saved });
  }

  function close() {
    setDraft(null);
    // The button is back in the tree only after this render.
    setTimeout(() => editButton.current?.focus());
  }

  function change(field: Field, value: string) {
    setDraft((current) => (current ? { ...current, [field]: value } : current));
    setInvalid((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const next: Numbers = {
      phone: draft.phone.trim(),
      extension: draft.extension.trim(),
    };
    const problems: Partial<Numbers> = {
      ...(next.phone && !PHONE.test(next.phone)
        ? { phone: mc.phoneInvalid }
        : {}),
      ...(next.extension && !EXTENSION.test(next.extension)
        ? { extension: mc.extensionInvalid }
        : {}),
    };
    if (problems.phone || problems.extension) {
      setInvalid(problems);
      inputs.current[problems.phone ? "phone" : "extension"]?.focus();
      return;
    }

    setSaving(true);
    setFailure(null);
    const result = await updateMyProfile(next);
    setSaving(false);
    if (!result.ok) return setFailure(result.message);
    setSaved({
      phone: result.data.phone ?? "",
      extension: result.data.extension ?? "",
    });
    close();
    message.success(mc.saved);
  }

  const dirty =
    !!draft &&
    (draft.phone.trim() !== saved.phone ||
      draft.extension.trim() !== saved.extension);

  function value(field: Field) {
    return saved[field] ? (
      <span className="tabular-nums">{saved[field]}</span>
    ) : (
      <>
        <span className="text-gray-500">{mc.unset}</span>
        <Button
          type="link"
          size="small"
          className="h-auto! p-0!"
          onClick={() => open(field)}
        >
          {mc.add}
        </Button>
      </>
    );
  }

  function input(field: Field) {
    if (!draft) return null;
    const errorId = `profile-${field}-error`;
    return (
      <div className="grid w-full max-w-[300px] gap-1">
        <Input
          id={`profile-${field}`}
          ref={(node) => {
            inputs.current[field] = node;
          }}
          autoFocus={focusOn === field}
          value={draft[field]}
          inputMode={field === "phone" ? "tel" : "numeric"}
          autoComplete={field === "phone" ? "tel" : "off"}
          maxLength={field === "phone" ? 18 : 4}
          placeholder={
            field === "phone" ? mc.phonePlaceholder : mc.extensionPlaceholder
          }
          className={`tabular-nums ${field === "extension" ? "max-w-[120px]" : ""}`}
          status={invalid[field] ? "error" : undefined}
          aria-invalid={!!invalid[field]}
          aria-describedby={invalid[field] ? errorId : undefined}
          onChange={(event) =>
            change(
              field,
              field === "extension"
                ? event.target.value.replace(/\D/g, "")
                : event.target.value,
            )
          }
        />
        {invalid[field] && (
          <span id={errorId} className="text-xs text-[var(--app-danger)]">
            {invalid[field]}
          </span>
        )}
      </div>
    );
  }

  return (
    <Panel
      className={
        draft
          ? "border-[var(--app-primary)]! shadow-[0_0_0_2px_var(--app-primary-soft)]"
          : ""
      }
    >
      <Section
        id="profile-contact"
        title={mc.title}
        extra={
          !draft && (
            <Button
              ref={editButton}
              size="small"
              icon={<EditOutlined />}
              onClick={() => open("phone")}
            >
              {mc.edit}
            </Button>
          )
        }
      >
        <form
          noValidate
          onSubmit={(event) => void submit(event)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && draft && !saving) close();
          }}
        >
          <Ledger>
            <LedgerRow
              label={
                draft ? <label htmlFor="profile-phone">{mc.phone}</label> : mc.phone
              }
            >
              {draft ? input("phone") : value("phone")}
            </LedgerRow>
            <LedgerRow
              label={
                draft ? (
                  <label htmlFor="profile-extension">{mc.extension}</label>
                ) : (
                  mc.extension
                )
              }
            >
              {draft ? input("extension") : value("extension")}
            </LedgerRow>
            <LedgerRow label={mc.email}>{email ?? messages.profile.none}</LedgerRow>
          </Ledger>

          {draft && (
            <div className="mt-3.5 border-t border-[var(--app-border-soft)] pt-3.5">
              {failure && (
                <div role="alert" className="mb-2 text-[13px] text-[var(--app-danger)]">
                  {failure}
                </div>
              )}
              <div className="flex gap-2 @max-lg:[&>*]:flex-1">
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={saving}
                  disabled={!dirty}
                >
                  {saving ? mc.saving : mc.save}
                </Button>
                <Button onClick={close} disabled={saving}>
                  {mc.cancel}
                </Button>
              </div>
            </div>
          )}
        </form>
      </Section>
    </Panel>
  );
}
