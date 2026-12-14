"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button } from "antd";
import { acknowledgeEdits } from "@/lib/api/client-requests";
import { messages } from "@/lib/messages";

/**
 * The other side changed this request since the viewer last looked: who, how
 * much, and a way to see it and to say "seen". Stays until acknowledged, so an
 * edit made while the viewer was away is not lost under the fold.
 */
export function EditBanner({
  requestId,
  title,
  description,
  changesAnchor,
}: {
  readonly requestId: string;
  readonly title: string;
  readonly description: string;
  /** The card that holds the edited fields. */
  readonly changesAnchor: string;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const m = messages.requestDetail.edit;

  async function acknowledge() {
    setBusy(true);
    const result = await acknowledgeEdits(requestId);
    setBusy(false);
    if (!result.ok) {
      void message.error(result.message ?? messages.common.loadError);
      return;
    }
    void message.success(m.acknowledged);
    router.refresh();
  }

  return (
    <Alert
      type="warning"
      showIcon
      className="bg-[var(--app-warning-soft)]! border-[var(--app-warning)]!"
      title={title}
      description={description}
      action={
        <div className="flex flex-wrap gap-2">
          <Button size="small" href={`#${changesAnchor}`}>
            {m.viewChanges}
          </Button>
          <Button
            size="small"
            type="primary"
            loading={busy}
            onClick={() => void acknowledge()}
          >
            {m.acknowledge}
          </Button>
        </div>
      }
    />
  );
}
