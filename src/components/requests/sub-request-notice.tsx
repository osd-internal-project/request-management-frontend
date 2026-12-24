"use client";

import { Alert, App } from "antd";
import Text from "antd/es/typography/Text";
import type { ReactNode } from "react";
import { getSubRequestSummary } from "@/lib/api/client-requests";
import type { OpenSubRequest, SubRequestSummary } from "@/lib/api/types";
import { messages } from "@/lib/messages";

const t = messages.requestDetail.subRequests;

/** The number people know it by; a draft has none yet, only its type. */
export function subRequestName(sub: OpenSubRequest): string {
  return [sub.requestNo, sub.typeName].filter(Boolean).join(" · ");
}

/** One open sub-request: which it is, where it stands, who has it. */
export function SubRequestLine({
  sub,
  note,
}: {
  readonly sub: OpenSubRequest;
  /** Said in place of the person — why this one is treated differently. */
  readonly note?: string | null;
}) {
  const person =
    sub.status === "draft"
      ? sub.requester && messages.requestDetail.treeCreatedBy(sub.requester.displayName)
      : sub.holder?.displayName;

  return (
    <span className="block min-w-0 text-sm">
      <span className="block break-words">{subRequestName(sub)}</span>
      <Text type="secondary" className="block text-xs">
        {[messages.myWork.status[sub.status] ?? sub.status, note ?? person]
          .filter(Boolean)
          .join(" · ")}
      </Text>
    </span>
  );
}

/** A list long enough to need scrolling must not push the buttons off a phone. */
export function SubRequestList({ children }: { readonly children: ReactNode }) {
  return (
    <ul className="m-0 mt-1 max-h-52 list-none space-y-2 overflow-y-auto p-0">{children}</ul>
  );
}

/**
 * What finishing or closing a main request leaves behind (24 ธ.ค. 2569). A
 * warning only: the sub-requests carry on by themselves.
 *
 * `null` is a list that failed to load — said, not hidden, and no reason to
 * stop somebody whose own work is done.
 */
export function SubRequestNotice({ summary }: { readonly summary: SubRequestSummary | null }) {
  if (!summary) return <Alert type="warning" showIcon title={t.loadFailed} />;

  const { open, missing } = summary;
  if (!open.length && !missing.length) return null;

  return (
    <div className="flex flex-col gap-2">
      {open.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={t.stillOpen(open.length)}
          description={
            <SubRequestList>
              {open.map((sub) => (
                <li key={sub.id}>
                  <SubRequestLine sub={sub} />
                </li>
              ))}
            </SubRequestList>
          }
        />
      )}
      {missing.length > 0 && (
        <Alert
          type="warning"
          showIcon
          title={t.notRaised(missing.map((item) => item.name).join(", "))}
        />
      )}
      {open.length > 0 && (
        <Text type="secondary" className="text-xs">
          {t.carryOn}
        </Text>
      )}
    </div>
  );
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
