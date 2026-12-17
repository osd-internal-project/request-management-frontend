"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Modal } from "antd";
import Paragraph from "antd/es/typography/Paragraph";
import { EditOutlined, LockOutlined } from "@ant-design/icons";
import { saveDraft, saveReceiverForm } from "@/lib/api/client-requests";
import { failureText } from "@/lib/api/client";
import { FIELD_GRID, FIELD_SPAN } from "@/components/requests/field-grid";
import { SchemaField } from "@/components/requests/request-form";
import {
  fieldWidthOf,
  fieldOrder,
  type EditSide,
  type FormSchema,
  type LockReason,
} from "@/lib/api/types";
import { messages } from "@/lib/messages";

/**
 * The [แก้ไข] on a side's card and the dialog behind it. Fields the system keeps
 * as submitted render inert on the sunken surface with the reason, so the person
 * sees why a value will not move instead of finding out from a 422.
 */
export function RequestEditButton({
  requestId,
  side,
  schema,
  values,
  lockedFields,
  updatedAt,
  hint,
}: {
  readonly requestId: string;
  readonly side: EditSide;
  readonly schema: FormSchema;
  readonly values: Record<string, unknown>;
  readonly lockedFields: Readonly<Record<string, LockReason>>;
  /** Where this edit started; the server answers `REQ_STALE` if it moved since. */
  readonly updatedAt?: string;
  readonly hint: string;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>(values);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; stale: boolean } | null>(
    null,
  );
  const m = messages.requestDetail.edit;

  const required = new Set(schema.required ?? []);
  const fields = Object.entries(schema.properties ?? {}).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );

  function start() {
    setDraft(values);
    setError(null);
    setOpen(true);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const result =
      side === "requester"
        ? await saveDraft(requestId, {
            form_data: draft,
            expected_updated_at: updatedAt,
          })
        : await saveReceiverForm(requestId, draft, updatedAt);
    setBusy(false);

    if (!result.ok) {
      const stale = result.code === "REQ_STALE";
      setError({ text: stale ? m.stale : failureText(result), stale });
      return;
    }
    setOpen(false);
    void message.success(m.saved);
    router.refresh();
  }

  function reload() {
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button size="small" icon={<EditOutlined />} onClick={start}>
        {m.editButton}
      </Button>
      <Modal
        open={open}
        title={side === "requester" ? m.requestModalTitle : m.workModalTitle}
        okText={m.save}
        cancelText={m.close}
        confirmLoading={busy}
        onOk={() => void save()}
        onCancel={() => setOpen(false)}
        width={760}
        destroyOnHidden
      >
        <div className="flex flex-col gap-4">
          <Paragraph type="secondary" className="mb-0! text-xs">
            {hint}
          </Paragraph>
          {error && (
            <Alert
              type="error"
              showIcon
              title={error.text}
              action={
                error.stale ? (
                  <Button size="small" onClick={reload}>
                    {m.staleReload}
                  </Button>
                ) : undefined
              }
            />
          )}
          <div className={FIELD_GRID}>
            {fields.map(([name, property]) => {
              const field = (
                <SchemaField
                  key={name}
                  name={name}
                  property={property}
                  required={required.has(name)}
                  value={draft[name]}
                  onChange={(next) =>
                    setDraft((current) => ({ ...current, [name]: next }))
                  }
                />
              );
              const reason = lockedFields[name];
              if (!reason) return field;
              return (
                <div
                  key={name}
                  className={`rounded-lg bg-[var(--app-surface-sunken)] p-2 ${
                    FIELD_SPAN[fieldWidthOf(property, "half")]
                  }`}
                >
                  <div inert>{field}</div>
                  <p className="mt-1 mb-0 flex items-center gap-1 text-xs text-[var(--app-text-muted)]">
                    <LockOutlined aria-hidden />
                    {m.lockReason[reason] ?? reason}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </>
  );
}
