"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Modal } from "antd";
import Paragraph from "antd/es/typography/Paragraph";
import { EditOutlined, LockOutlined } from "@ant-design/icons";
import { saveDraft, saveReceiverForm } from "@/lib/api/client-requests";
import { FIELD_GRID, FIELD_SPAN } from "@/components/requests/field-grid";
import { fieldOf, type FieldProblem } from "@/components/requests/field-errors";
import { withoutNeededBy } from "@/components/requests/needed-by";
import { useFailurePlace } from "@/components/requests/request-failure-context";
import { useFieldErrors } from "@/components/requests/use-field-errors";
import { NeededByField, SchemaField } from "@/components/requests/request-form";
import {
  fieldWidthOf,
  fieldOrder,
  type EditSide,
  type FieldWidth,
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
  neededBy,
}: {
  readonly requestId: string;
  readonly side: EditSide;
  readonly schema: FormSchema;
  readonly values: Record<string, unknown>;
  readonly lockedFields: Readonly<Record<string, LockReason>>;
  /** Where this edit started; the server answers `REQ_STALE` if it moved since. */
  readonly updatedAt?: string;
  readonly hint: string;
  /** The requester's side only: วันที่ต้องการ is a column of the request, not an answer. */
  readonly neededBy?: {
    readonly value: string | null;
    readonly required: boolean;
    readonly setsDeadline: boolean;
    /** Once sent, the date changes only after the request comes back. */
    readonly editable: boolean;
  };
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, unknown>>(values);
  const [day, setDay] = useState(neededBy?.value ?? null);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const m = messages.requestDetail.edit;

  const required = new Set(schema.required ?? []);
  const fields = Object.entries(
    neededBy
      ? withoutNeededBy(schema.properties ?? {})
      : (schema.properties ?? {}),
  ).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );
  const [problems, fieldsRoot] = useFieldErrors(
    (key) =>
      (Boolean(neededBy) && key === "needed_by_date") ||
      fields.some(([name]) => name === fieldOf(key)),
  );

  function start() {
    setDraft(values);
    setDay(neededBy?.value ?? null);
    problems.clear();
    setStale(false);
    setOpen(true);
  }

  // "ยื่น" is pressed at the top of the page; what it lacks is filled in here.
  useFailurePlace(side === "requester" ? "request" : null, correct);
  function correct(found: readonly FieldProblem[]): readonly string[] {
    const marked = Object.keys(problems.mark(found));
    if (marked.length) {
      setDraft(values);
      setDay(neededBy?.value ?? null);
      setStale(false);
      setOpen(true);
    }
    return marked;
  }

  async function save() {
    setBusy(true);
    problems.clear();
    setStale(false);
    const result =
      side === "requester"
        ? await saveDraft(requestId, {
            form_data: withoutNeededBy(draft),
            ...(neededBy?.editable ? { needed_by_date: day } : {}),
            expected_updated_at: updatedAt,
          })
        : await saveReceiverForm(requestId, draft, updatedAt);
    setBusy(false);

    if (!result.ok) {
      if (result.code === "REQ_STALE") setStale(true);
      else problems.show(result);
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
        <div className="flex flex-col gap-4" ref={fieldsRoot}>
          <Paragraph type="secondary" className="mb-0! text-xs">
            {hint}
          </Paragraph>
          {stale && (
            <Alert
              type="error"
              showIcon
              title={m.stale}
              action={
                <Button size="small" onClick={reload}>
                  {m.staleReload}
                </Button>
              }
            />
          )}
          <div className={FIELD_GRID}>
            {neededBy && (
              <LockedField
                width="half"
                reason={neededBy.editable ? null : messages.requestForm.neededByLocked}
              >
                <NeededByField
                  value={day}
                  onChange={(next) => {
                    setDay(next);
                    problems.clearField("needed_by_date");
                  }}
                  required={neededBy.required}
                  setsDeadline={neededBy.setsDeadline}
                  error={problems.errors.needed_by_date}
                />
              </LockedField>
            )}
            {fields.map(([name, property]) => {
              const field = (
                <SchemaField
                  key={name}
                  name={name}
                  property={property}
                  required={required.has(name)}
                  value={draft[name]}
                  errors={problems.errors}
                  onChange={(next) => {
                    setDraft((current) => ({ ...current, [name]: next }));
                    problems.clearField(name);
                  }}
                />
              );
              const reason = lockedFields[name];
              return (
                <LockedField
                  key={name}
                  width={fieldWidthOf(property, "half")}
                  reason={reason ? (m.lockReason[reason] ?? reason) : null}
                >
                  {field}
                </LockedField>
              );
            })}
          </div>
        </div>
      </Modal>
    </>
  );
}

/** A field that keeps its value, inert and with why; without a reason, just the field. */
function LockedField({
  width,
  reason,
  children,
}: {
  readonly width: FieldWidth;
  readonly reason: string | null;
  readonly children: ReactNode;
}) {
  if (!reason) return <>{children}</>;
  return (
    <div
      className={`rounded-lg bg-[var(--app-surface-sunken)] p-2 ${FIELD_SPAN[width]}`}
    >
      <div inert>{children}</div>
      <p className="mt-1 mb-0 flex items-center gap-1 text-xs text-[var(--app-text-muted)]">
        <LockOutlined aria-hidden />
        {reason}
      </p>
    </div>
  );
}
