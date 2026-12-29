"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { App, Button, Upload } from "antd";
import Text from "antd/es/typography/Text";
import { DeleteOutlined, PaperClipOutlined } from "@ant-design/icons";
import {
  attachmentFileUrl,
  removeAttachment,
  removeWorkAttachment,
  uploadWorkAttachment,
} from "@/lib/api/client-requests";
import { hasStoredFile, type EditSide, type RequestAttachment } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { FilePreviewLink } from "@/components/ui/file-preview";
import { FileNo } from "@/components/ui/file-no";

function fileSize(bytes: number): string {
  return bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(Math.round(bytes / 1024), 1)} KB`;
}

/**
 * One side's files. A delete button only on the ones the server would let this
 * viewer remove (`removableIds`, decided on the page from the same rules).
 */
export function RequestFileList({
  requestId,
  side,
  files,
  removableIds,
}: {
  readonly requestId: string;
  readonly side: EditSide;
  readonly files: readonly RequestAttachment[];
  readonly removableIds: readonly string[];
}) {
  const { message, modal } = App.useApp();
  const router = useRouter();
  const m = messages.requestDetail;

  function remove(file: RequestAttachment) {
    void modal.confirm({
      title: m.edit.removeFileConfirm(file.fileName),
      content: <FileNo value={file.fileNo} />,
      okText: m.edit.removeFile,
      okButtonProps: { danger: true },
      cancelText: m.edit.close,
      onOk: async () => {
        const result =
          side === "requester"
            ? await removeAttachment(requestId, file.id)
            : await removeWorkAttachment(requestId, file.id);
        if (!result.ok) {
          void message.error({
            content:
              result.code === "REQ_DOC_MISSING"
                ? m.edit.requiredFileLocked
                : (result.message ?? messages.common.loadError),
            duration: 8,
          });
          return;
        }
        router.refresh();
      },
    });
  }

  if (!files.length) {
    return <Text type="secondary">{m.edit.noFiles}</Text>;
  }

  return (
    <ul className="m-0 list-none divide-y divide-black/5 p-0">
      {files.map((entry) => (
        <li key={entry.id} className="flex items-start gap-2 py-2 text-sm">
          <div className="min-w-0 flex-1">
            {hasStoredFile(entry) ? (
              <FilePreviewLink
                href={attachmentFileUrl(requestId, entry.id)}
                fileName={entry.fileName}
                mimeType={entry.mimeType}
                sizeBytes={entry.sizeBytes}
                fileNo={entry.fileNo}
              />
            ) : (
              entry.fileName
            )}{" "}
            <Text type="secondary">· {fileSize(entry.sizeBytes)}</Text>
            <FileNo value={entry.fileNo} />
            {!hasStoredFile(entry) && (
              <Text type="secondary" className="block text-xs">
                {m.noFile}
              </Text>
            )}
          </div>
          {removableIds.includes(entry.id) && (
            <Button
              size="small"
              type="text"
              icon={<DeleteOutlined />}
              aria-label={m.edit.removeFileConfirm(entry.fileName)}
              onClick={() => remove(entry)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Whoever carries the work attaches a file of it; no document code. */
export function WorkFileUpload({ requestId }: { readonly requestId: string }) {
  const { message } = App.useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function attach(file: File) {
    setBusy(true);
    const result = await uploadWorkAttachment(requestId, file);
    setBusy(false);
    if (result.ok) router.refresh();
    else {
      void message.error({
        content: result.message ?? messages.common.loadError,
        duration: 8,
      });
    }
  }

  return (
    <div className="mt-2">
      <Upload
        showUploadList={false}
        beforeUpload={(file) => {
          void attach(file);
          return false;
        }}
      >
        <Button size="small" icon={<PaperClipOutlined />} loading={busy}>
          {messages.requestDetail.edit.attachWork}
        </Button>
      </Upload>
    </div>
  );
}
