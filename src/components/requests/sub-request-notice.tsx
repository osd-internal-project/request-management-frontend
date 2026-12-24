"use client";

import { App } from "antd";
import Text from "antd/es/typography/Text";
import { getSubRequestSummary } from "@/lib/api/client-requests";
import type { SubRequestSummary } from "@/lib/api/types";
import { messages } from "@/lib/messages";

const t = messages.requestDetail.subRequests;

/**
 * What finishing or closing a main request leaves behind (24 ธ.ค. 2569): one
 * line with the counts. Which ones they are is on the page underneath.
 *
 * `null` is a list that failed to load — said, not hidden, and no reason to
 * stop somebody whose own work is done.
 */
export function SubRequestNotice({ summary }: { readonly summary: SubRequestSummary | null }) {
  const lines = summary
    ? [
        summary.open.length ? t.stillOpen(summary.open.length) : null,
        summary.missing.length ? t.notRaised(summary.missing.length) : null,
      ].filter(Boolean)
    : [t.loadFailed];

  return lines.length ? <Text type="secondary">{lines.join(" · ")}</Text> : null;
}

/** Only what belongs to one step of the main request's flow. */
function ofStep(summary: SubRequestSummary, requestId: string, step: string): SubRequestSummary {
  return {
    open: summary.open.filter(
      (sub) => sub.parentRequestId === requestId && sub.parentStepCode === step,
    ),
    missing: summary.missing.filter((item) => item.stepCode === step),
  };
}

/**
 * Asks before a move that leaves sub-requests behind, and goes straight through
 * when there is nothing to say. The requester's unread edits share the dialog:
 * two in a row for one press is how neither gets read.
 */
export function useSubRequestCheck() {
  const { modal } = App.useApp();

  return async function check({
    requestId,
    step,
    title,
    body,
    unreadEdits = 0,
    onOk,
  }: {
    readonly requestId: string;
    /** Leaving this step: only what was raised, or suggested, in it. */
    readonly step?: string;
    readonly title: string;
    /** Set when the move is confirmed anyway; the notice joins it. */
    readonly body?: string;
    readonly unreadEdits?: number;
    readonly onOk: () => Promise<unknown>;
  }): Promise<void> {
    const result = await getSubRequestSummary(requestId);
    const summary = !result.ok
      ? null
      : step
        ? ofStep(result.data, requestId, step)
        : result.data;

    const quiet = summary !== null && !summary.open.length && !summary.missing.length;
    if (quiet && !unreadEdits && !body) {
      await onOk();
      return;
    }

    const edit = messages.requestDetail.edit;
    void modal.confirm({
      title,
      content: (
        <div className="flex flex-col gap-3">
          {body && <span>{body}</span>}
          {unreadEdits > 0 && <span>{edit.confirmCompleteBody(unreadEdits)}</span>}
          <SubRequestNotice summary={summary} />
        </div>
      ),
      okText: title,
      cancelText: t.back,
      width: 480,
      onOk,
    });
  };
}
