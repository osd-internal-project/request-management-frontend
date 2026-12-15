"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card, Tooltip } from "antd";
import Paragraph from "antd/es/typography/Paragraph";
import { completeRequest, saveReceiverForm } from "@/lib/api/client-requests";
import { failureText } from "@/lib/api/client";
import { FIELD_GRID } from "@/components/requests/field-grid";
import { SchemaField } from "@/components/requests/request-form";
import { fieldOrder, type FormSchema } from "@/lib/api/types";
import { messages } from "@/lib/messages";

/**
 * H2.2 ข้อ 3 — the form the receiver fills in before declaring the work done.
 *
 * The second half of a request type. The requester says what they want; this
 * says what was done about it — what was checked, what was issued, what it
 * cost. Until now there was nowhere to put any of that, so it went into the
 * requester's fields or into nothing.
 *
 * It carries the `ทำเสร็จแล้ว` button rather than sitting beside it: finishing
 * *is* submitting this form, and two controls for one action is how a request
 * gets completed with the form still blank. A type with no second form keeps
 * the plain button in `RequestActions` and never renders this.
 *
 * The backend re-checks every required field (`assertReceiverFormComplete`)
 * against the schema **snapshotted at submit**, so a type edited while this was
 * being worked on cannot change what finishing it requires.
 */
export function ReceiverForm({
  requestId,
  schema,
  initial,
  blocked = false,
  updatedAt,
  unreadEdits = 0,
}: {
  readonly requestId: string;
  readonly schema: FormSchema;
  /** Whatever was already saved — a completion can be attempted twice. */
  readonly initial: Record<string, unknown>;
  /** A required sub request is still missing; the server would refuse. */
  readonly blocked?: boolean;
  /** For "บันทึกร่าง": a save over someone else's answers `REQ_STALE`. */
  readonly updatedAt?: string;
  /** The requester's edits this receiver has not acknowledged; asked about before finishing. */
  readonly unreadEdits?: number;
}) {
  // antd's `message` from context, so it inherits the app theme.
  const { message, modal } = App.useApp();
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const required = new Set(schema.required ?? []);

  // Explicit, because `jsonb` returns the properties sorted by key length —
  // see `fieldOrder`. Sorting a copy keeps the schema object untouched.
  const fields = Object.entries(schema.properties ?? {}).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );

  /** A draft: kept without finishing, completeness checked only by "ทำเสร็จแล้ว". */
  async function saveDraft() {
    setSaving(true);
    setError(null);
    const result = await saveReceiverForm(requestId, values, updatedAt);
    setSaving(false);
    if (!result.ok) {
      setError(
        result.code === "REQ_STALE"
          ? messages.requestDetail.edit.stale
          : failureText(result),
      );
      return;
    }
    void message.success(messages.requestDetail.edit.draftSaved);
    router.refresh();
  }

  function finish() {
    if (!unreadEdits) {
      void submit();
      return;
    }
    const m = messages.requestDetail.edit;
    void modal.confirm({
      title: m.confirmCompleteTitle,
      content: m.confirmCompleteBody(unreadEdits),
      okText: m.confirmCompleteOk,
      cancelText: m.close,
      onOk: () => submit(),
    });
  }

  async function submit() {
    setBusy(true);
    setError(null);

    const result = await completeRequest(requestId, values);

    setBusy(false);

    if (!result.ok) {
      // The backend names every missing field at once, in `details`.
      setError(failureText(result));
      return;
    }

    void message.success(messages.requestDetail.actionDone);
    router.refresh();
  }

  return (
    <Card title={messages.requestDetail.receiverFormTitle} size="small">
      <div className="space-y-4">
        {error && <Alert type="error" showIcon title={error} />}

        <Paragraph type="secondary" className="mb-0! text-xs">
          {messages.requestDetail.receiverFormHint}
        </Paragraph>

        <div className={FIELD_GRID}>
          {fields.map(([name, property]) => (
            <SchemaField
              key={name}
              name={name}
              property={property}
              required={required.has(name)}
              value={values[name]}
              onChange={(next) =>
                setValues((current) => ({ ...current, [name]: next }))
              }
            />
          ))}
        </div>

        <Tooltip
          title={
            blocked ? messages.requestDetail.completeBlockedBySubRequests : null
          }
        >
          <Button
            type="primary"
            loading={busy}
            disabled={blocked}
            onClick={finish}
          >
            {messages.requestDetail.complete}
          </Button>
        </Tooltip>
        <Button
          className="ml-2"
          loading={saving}
          onClick={() => void saveDraft()}
        >
          {messages.requestDetail.edit.saveDraft}
        </Button>
      </div>
    </Card>
  );
}
