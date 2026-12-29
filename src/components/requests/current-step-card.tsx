"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card, ConfigProvider, Tag } from "antd";
import Text from "antd/es/typography/Text";
import {
  attachmentFileUrl,
  removeAttachment,
  saveStepForm,
  uploadAttachment,
} from "@/lib/api/client-requests";
import { FIELD_GRID } from "@/components/requests/field-grid";
import {
  DOC_ERROR,
  FieldError,
  FilePickButton,
  SchemaField,
} from "@/components/requests/request-form";
import { docKey, fieldOf } from "@/components/requests/field-errors";
import { useFailurePlace } from "@/components/requests/request-failure-context";
import { useFieldErrors } from "@/components/requests/use-field-errors";
import {
  fieldOrder,
  isRequiredDoc,
  type FormSchema,
  type RequestAttachment,
  type RequiredDoc,
} from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { FilePreviewLink } from "@/components/ui/file-preview";
import { FileNo } from "@/components/ui/file-no";

const t = messages.requestDetail.flow;

/** The work of the current flow step: its form (saved as a draft) and the documents it asks for. */
export function CurrentStepCard({
  requestId,
  stepName,
  formSchema,
  initial,
  requiresApproval,
  isLast,
  canEdit,
  hint,
  requiredDocs = [],
  attachments = [],
}: {
  readonly requestId: string;
  readonly stepName: string;
  readonly formSchema: FormSchema | null;
  readonly initial: Record<string, unknown>;
  readonly requiresApproval: boolean;
  readonly isLast: boolean;
  /** Only whoever holds the step. */
  readonly canEdit: boolean;
  /** Set while an approver is checking this step: what saving it does. */
  readonly hint?: string;
  /** v2 requester steps: documents to attach before leaving the step. */
  readonly requiredDocs?: readonly RequiredDoc[];
  readonly attachments?: readonly RequestAttachment[];
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const [busy, setBusy] = useState(false);
  const [problems, fieldsRoot] = useFieldErrors(
    (key) =>
      fieldOf(key) in (formSchema?.properties ?? {}) ||
      requiredDocs.some((doc) => docKey(doc.name) === key),
  );
  // "ไปขั้นถัดไป" is pressed at the top of the page; what it lacks is filled in here.
  useFailurePlace("step", (found) => Object.keys(problems.mark(found)));

  const required = new Set(formSchema?.required ?? []);
  const fields = Object.entries(formSchema?.properties ?? {}).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );

  async function attach(file: File, doc: RequiredDoc) {
    setBusy(true);
    const added = await uploadAttachment(requestId, file, doc.code);
    setBusy(false);
    if (!added.ok) {
      problems.show(added);
      return;
    }
    problems.clearField(docKey(doc.name));
    router.refresh();
  }

  async function detach(attachmentId: string) {
    const removed = await removeAttachment(requestId, attachmentId);
    if (!removed.ok) problems.show(removed);
    else router.refresh();
  }

  async function save() {
    setBusy(true);
    problems.clear();
    const result = await saveStepForm(requestId, values);
    setBusy(false);

    if (!result.ok) {
      problems.show(result);
      return;
    }
    void message.success(
      hint ? messages.requestDetail.edit.saved : t.draftSaved,
    );
    router.refresh();
  }

  return (
    <Card title={t.currentStep(stepName)} size="small">
      <div className="space-y-4" ref={fieldsRoot}>
        {hint && canEdit && (
          <Text type="secondary" className="block text-xs">
            {hint}
          </Text>
        )}
        {requiresApproval && <Alert type="info" showIcon title={t.needsApproval} />}
        {isLast && <Alert type="info" showIcon title={t.lastStep} />}

        {requiredDocs.length > 0 && (
          <ul className="m-0 list-none space-y-2 p-0">
            {requiredDocs.map((doc) => {
              const attached = attachments.find((entry) => entry.docCode === doc.code);
              const docError = problems.errors[docKey(doc.name)];
              return (
                <li
                  key={doc.code}
                  data-field-error={docError ? "" : undefined}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm ${
                    docError ? DOC_ERROR : "border-black/8"
                  }`}
                >
                  <Text strong>{doc.name}</Text>
                  {isRequiredDoc(doc) && !attached && <Tag color="orange">{t.docMissing}</Tag>}
                  {attached ? (
                    <>
                      <div className="min-w-0">
                        <FilePreviewLink
                          href={attachmentFileUrl(attached.requestId, attached.id)}
                          fileName={attached.fileName}
                          fileNo={attached.fileNo}
                          mimeType={attached.mimeType}
                          sizeBytes={attached.sizeBytes}
                          className="text-xs"
                        />
                        <FileNo value={attached.fileNo} />
                      </div>
                      {canEdit && (
                        <Button
                          size="small"
                          type="link"
                          danger
                          className="ms-auto px-0!"
                          onClick={() => void detach(attached.id)}
                        >
                          {messages.requestForm.remove}
                        </Button>
                      )}
                    </>
                  ) : (
                    canEdit && (
                      <FilePickButton
                        className="ms-auto"
                        busy={busy}
                        disabled={busy}
                        onPick={(file) => void attach(file, doc)}
                      />
                    )
                  )}
                  <FieldError text={docError} />
                </li>
              );
            })}
          </ul>
        )}

        {fields.length > 0 ? (
          <>
            <Text strong className="block">
              {t.stepForm}
            </Text>
            <ConfigProvider componentDisabled={!canEdit}>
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
            </ConfigProvider>
            {canEdit && (
              <Button loading={busy} onClick={() => void save()}>
                {hint ? messages.requestDetail.edit.save : t.saveDraft}
              </Button>
            )}
          </>
        ) : (
          <Text type="secondary">{t.noForm}</Text>
        )}
      </div>
    </Card>
  );
}
