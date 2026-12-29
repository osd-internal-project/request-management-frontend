"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Tag, Upload } from "antd";
import { uploadAttachment } from "@/lib/api/client-requests";
import type { RequiredDoc } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { docKey } from "@/components/requests/field-errors";
import { FieldError } from "@/components/requests/request-form";
import { useFailurePlace } from "@/components/requests/request-failure-context";
import { useFieldErrors } from "@/components/requests/use-field-errors";

/**
 * Attach the documents a draft still needs, from the request's own page.
 *
 * A draft raised by another screen (PRA, SOLA, …) never passes through the
 * new-request form, so for a type with a required document — DSC asks for
 * ใบเสนอราคาฉบับร่าง — submit answered "เอกสารบังคับยังไม่ครบ" with nowhere on
 * the page to attach one. Each missing required document gets its own button,
 * so the file lands under the code the server checks.
 */
export function DraftAttachments({
  requestId,
  requiredDocs,
  attachedCodes,
  replaceable = false,
}: {
  readonly requestId: string;
  readonly requiredDocs: readonly RequiredDoc[];
  readonly attachedCodes: readonly string[];
  /** While an approver waits, a required document goes only after its newer file is in. */
  readonly replaceable?: boolean;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState<string | null>(null);
  const m = messages.requestForm;
  const [problems, fieldsRoot] = useFieldErrors((key) =>
    requiredDocs.some((doc) => docKey(doc.name) === key),
  );
  useFailurePlace("documents", (found) => Object.keys(problems.mark(found)));

  async function attach(file: File, docCode?: string) {
    setUploading(docCode ?? "");
    const added = await uploadAttachment(requestId, file, docCode);
    setUploading(null);

    if (!added.ok) {
      problems.show(added);
      return;
    }
    const doc = requiredDocs.find((entry) => entry.code === docCode);
    if (doc) problems.clearField(docKey(doc.name));
    router.refresh();
  }

  const picker = (docCode: string | undefined, label: string) => (
    <Upload
      showUploadList={false}
      beforeUpload={(file) => {
        void attach(file, docCode);
        return false;
      }}
    >
      <Button size="small" loading={uploading === (docCode ?? "")}>
        {label}
      </Button>
    </Upload>
  );

  return (
    <div className="mt-2 space-y-2" ref={fieldsRoot}>
      {requiredDocs.map((doc) => {
        const done = attachedCodes.includes(doc.code);
        const error = problems.errors[docKey(doc.name)];
        return (
          <div
            key={doc.code}
            data-field-error={error ? "" : undefined}
            className="flex flex-wrap items-center gap-2 text-sm"
          >
            <span>{doc.name}</span>
            {doc.required !== false && !done && (
              <Tag color="red">{m.missingDoc}</Tag>
            )}
            {!done && picker(doc.code, m.attachFile)}
            {done && replaceable && picker(doc.code, m.attachReplacement)}
            <FieldError text={error} />
          </div>
        );
      })}
      {picker(undefined, messages.requestDetail.attachOther)}
    </div>
  );
}
