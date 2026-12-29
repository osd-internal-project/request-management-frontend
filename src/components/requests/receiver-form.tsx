"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card } from "antd";
import Paragraph from "antd/es/typography/Paragraph";
import { completeRequest, saveReceiverForm } from "@/lib/api/client-requests";
import { FIELD_GRID } from "@/components/requests/field-grid";
import { SchemaField } from "@/components/requests/request-form";
import { fieldOf } from "@/components/requests/field-errors";
import { useFieldErrors } from "@/components/requests/use-field-errors";
import { useSubRequestCheck } from "@/components/requests/sub-request-notice";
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
  updatedAt,
  unreadEdits = 0,
}: {
  readonly requestId: string;
  readonly schema: FormSchema;
  /** Whatever was already saved — a completion can be attempted twice. */
  readonly initial: Record<string, unknown>;
  /** For "บันทึกร่าง": a save over someone else's answers `REQ_STALE`. */
  readonly updatedAt?: string;
  /** The requester's edits this receiver has not acknowledged; asked about before finishing. */
  readonly unreadEdits?: number;
}) {
  // antd's `message` from context, so it inherits the app theme.
  const { message } = App.useApp();
  const checkSubRequests = useSubRequestCheck();
  const [saving, setSaving] = useState(false);
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [problems, fieldsRoot] = useFieldErrors(
    (key) => fieldOf(key) in (schema.properties ?? {}),
  );

  const required = new Set(schema.required ?? []);

  // Explicit, because `jsonb` returns the properties sorted by key length —
  // see `fieldOrder`. Sorting a copy keeps the schema object untouched.
  const fields = Object.entries(schema.properties ?? {}).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );

  /** A draft: kept without finishing, completeness checked only by "ทำเสร็จแล้ว". */
  async function saveDraft() {
    setSaving(true);
    problems.clear();
    const result = await saveReceiverForm(requestId, values, updatedAt);
    setSaving(false);
    if (!result.ok) {
      if (result.code === "REQ_STALE") setStale(true);
      else problems.show(result);
      return;
    }
    void message.success(messages.requestDetail.edit.draftSaved);
    router.refresh();
  }

  async function finish() {
    setBusy(true);
    problems.clear();
    await checkSubRequests({
      requestId,
      title: messages.requestDetail.complete,
      unreadEdits,
      onOk: submit,
    });
    setBusy(false);
  }

  async function submit() {
    setBusy(true);

    const result = await completeRequest(requestId, values);

    setBusy(false);

    if (!result.ok) {
      // The backend names every missing field at once, in `details`.
      problems.show(result);
      return;
    }

    void message.success(messages.requestDetail.actionDone);
    router.refresh();
  }

  return (
    <Card title={messages.requestDetail.receiverFormTitle} size="small">
      <div className="space-y-4" ref={fieldsRoot}>
        {stale && (
          <Alert
            type="error"
            showIcon
            title={messages.requestDetail.edit.stale}
            action={
              <Button
                size="small"
                onClick={() => {
                  setStale(false);
                  router.refresh();
                }}
              >
                {messages.requestDetail.edit.staleReload}
              </Button>
            }
          />
        )}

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
              errors={problems.errors}
              onChange={(next) => {
                setValues((current) => ({ ...current, [name]: next }));
                problems.clearField(name);
              }}
            />
          ))}
        </div>

        <Button type="primary" loading={busy} onClick={() => void finish()}>
          {messages.requestDetail.complete}
        </Button>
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
