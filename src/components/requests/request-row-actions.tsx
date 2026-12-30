"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { App, Button, Space } from "antd";
import {
  cancelRequest,
  closeRequest,
  completeRequest,
  decideCase,
  declineRequest,
  getReturnReasons,
  getSubRequestSummary,
  receiveRequest,
  reopenRequest,
  resumeRequest,
  returnRequest,
} from "@/lib/api/client-requests";
import { ReasonDialog, type ReasonAction } from "@/components/requests/reason-dialog";
import {
  NO_ERRORS,
  problemsOf,
  toastOf,
  type Failure,
  type FieldErrors,
} from "@/components/requests/field-errors";
import { useSubRequestCheck } from "@/components/requests/sub-request-notice";
import type {
  CodedLabel,
  RequestRow,
  SubRequestChoice,
  SubRequestSummary,
} from "@/lib/api/types";
import type { Session } from "@/lib/session-shape";
import { offeredActions } from "@/components/requests/action-permissions";
import { messages } from "@/lib/messages";

/**
 * The moves offered from a list row, in the order they read on screen.
 *
 * A deliberate subset of what `available_actions` can contain. `submit`,
 * `assign` and `create_child` all need a form or a second screen, and a button
 * in a table cell that only ever opens the detail page is a worse version of
 * clicking the row.
 */
const ROW_ACTIONS = [
  "receive",
  "decline",
  "complete",
  "resume",
  "approve",
  "reject",
  "send_back",
  "return",
  "close",
  "reopen",
  "cancel",
] as const;

type RowAction = (typeof ROW_ACTIONS)[number];

const LABEL_FOR: Record<RowAction, string> = {
  receive: messages.requestDetail.receive,
  decline: messages.requestDetail.decline,
  complete: messages.requestDetail.complete,
  resume: messages.requestDetail.resume,
  approve: messages.requestDetail.approve,
  reject: messages.requestDetail.reject,
  send_back: messages.requestDetail.returnToRequester,
  return: messages.requestDetail.returnToRequester,
  close: messages.requestDetail.close,
  reopen: messages.requestDetail.reopen,
  cancel: messages.requestDetail.cancel,
};

/** The moves that go straight through; everything else asks for a reason. */
const IMMEDIATE: ReadonlySet<RowAction> = new Set(["receive", "resume"]);

/**
 * The action buttons on one row of งานค้างของฉัน / งานทั้งหมด.
 *
 * งานทั้งหมด was read-only until 4 ก.ย. 2569, on the argument that a button
 * offered beside somebody else's ticket is a button that answers 403. That was
 * true while the frontend had to guess who could do what. It no longer guesses:
 * `available_actions` is computed by the same `availableActions()` that
 * `assertMayAct` consults, so the row is offered exactly the moves the handler
 * will accept.
 *
 * Hiding a control is still convenience, never access control (ROLE-01) — the
 * backend re-checks every one of these.
 */
export function RequestRowActions({
  row,
  session,
}: {
  readonly row: RequestRow;
  readonly session: Session | null;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [busy, setBusy] = useState<RowAction | null>(null);
  const [asking, setAsking] = useState<RowAction | null>(null);
  const [reasons, setReasons] = useState<readonly CodedLabel[]>([]);
  const [subRequests, setSubRequests] = useState<SubRequestSummary | null>(null);
  /** What the server refused in the reason dialog that is open. */
  const [askErrors, setAskErrors] = useState<FieldErrors>(NO_ERRORS);
  const checkSubRequests = useSubRequestCheck();

  const allowed = offeredActions(row.available_actions, session);
  const offered = ROW_ACTIONS.filter((action) => allowed.has(action));

  if (!offered.length) return null;

  const caseId = row.approvalCases?.[0]?.id ?? "";

  async function run(
    action: RowAction,
    call: () => Promise<{ ok: boolean } & Failure>,
    done: () => string = () => messages.requestDetail.actionDone,
  ) {
    setBusy(action);
    setAskErrors(NO_ERRORS);
    const result = await call();
    setBusy(null);

    if (!result.ok) {
      // A row has no form: whatever is not the dialog's own is named in the message.
      const problems = problemsOf(result);
      const errors = Object.fromEntries(
        problems
          .filter((one) => DIALOG_FIELDS.includes(one.key))
          .map((one) => [one.key, one.text]),
      );
      setAskErrors(errors);
      void message.error({
        content: toastOf(result, problems, (key) => key in errors),
        duration: 8,
      });
      if (result.code === "APV_VERSION_STALE") router.refresh();
      return false;
    }

    void message.success(done());
    router.refresh();
    return true;
  }

  function perform(
    action: RowAction,
    note: string,
    reasonCode?: string,
    subChoice?: SubRequestChoice,
  ) {
    switch (action) {
      case "receive":
        return run(action, () => receiveRequest(row.id));
      case "decline":
        return run(action, () => declineRequest(row.id, { reason: note }));
      case "complete":
        return run(action, () => completeRequest(row.id));
      case "resume":
        return run(action, () => resumeRequest(row.id));
      case "approve":
      case "reject":
        return run(action, () =>
          decideCase(caseId, {
            decision: action === "approve" ? "approve" : "reject",
            note,
          }),
        );
      /*
        `send_back` is the decider's move on a case; `return` is the carrier's
        on the request itself. They land on the same label because they mean
        the same thing to the reader, but they are different endpoints and
        sending one to the other answers 400.
      */
      case "send_back":
        return run(action, () => decideCase(caseId, { decision: "return", note }));
      case "return":
        return run(action, () =>
          returnRequest(row.id, { reason_code: reasonCode, note }),
        );
      case "close":
        return run(action, () => closeRequest(row.id, note || undefined));
      case "reopen":
        return run(action, () => reopenRequest(row.id, { reason: note }));
      case "cancel":
        return cancel(note, subChoice);
    }
  }

  /** Says how many sub-requests went along, and how many stayed. */
  function cancel(reason: string, choice?: SubRequestChoice) {
    let done: string = messages.requestDetail.actionDone;
    return run(
      "cancel",
      async () => {
        const result = await cancelRequest(row.id, { reason, sub_requests: choice });
        if (result.ok && choice === "cancel") {
          const { cancelled, skipped } = result.data.sub_requests;
          done = messages.requestDetail.subRequests.cancelledWith(
            cancelled.length,
            skipped.length,
          );
        }
        return result;
      },
      () => done,
    );
  }

  /** `complete` asks for nothing, but says what it leaves open. */
  async function complete() {
    setBusy("complete");
    await checkSubRequests({
      requestId: row.id,
      title: messages.requestDetail.complete,
      onOk: () => perform("complete", ""),
    });
    setBusy(null);
  }

  /**
   * Opens the reason dialog. `return` first fetches the type's bounce causes —
   * a row does not carry them — so the picker shows when the type has a list
   * and stays hidden (remark only) when it does not. `cancel` and `close` first
   * read what is open underneath; without it `cancel` cannot ask its question.
   */
  async function ask(action: RowAction) {
    if (action === "cancel" || action === "close") {
      setBusy(action);
      const summary = await getSubRequestSummary(row.id);
      setBusy(null);

      if (!summary.ok && action === "cancel") {
        void message.error(messages.requestDetail.subRequests.cancelLoadFailed);
        return;
      }
      setSubRequests(summary.ok ? summary.data : null);
      setAsking(action);
      return;
    }

    if (action !== "return") {
      setAsking(action);
      return;
    }

    setBusy(action);
    const result = await getReturnReasons(row.id);
    setBusy(null);

    if (!result.ok) {
      void message.error(result.message ?? messages.common.loadError);
      return;
    }

    setReasons(result.data);
    setAsking(action);
  }

  return (
    /*
      The row itself navigates to the detail page. Without this the first click
      on any button would both fire the action and leave the list, so whatever
      the action reported would never be read.
    */
    <div onClick={(event) => event.stopPropagation()}>
      <Space size={4} wrap>
        {offered.map((action) => (
          <Button
            key={action}
            size="small"
            // type={action === "approve" || action === "receive" ? "primary" : "default"}
            type="link"
            danger={action === "reject" || action === "cancel"}
            loading={busy === action}
            onClick={() =>
              IMMEDIATE.has(action)
                ? void perform(action, "")
                : action === "complete"
                  ? void complete()
                  : void ask(action)
            }
          >
            {LABEL_FOR[action]}
          </Button>
        ))}
      </Space>

      <ReasonDialog
        action={asking ? (DIALOG_ACTION[asking] ?? null) : null}
        busy={busy !== null}
        reasons={reasons}
        returnToRequester={asking === "return"}
        subRequests={subRequests}
        errors={askErrors}
        onCancel={() => {
          setAsking(null);
          setAskErrors(NO_ERRORS);
        }}
        onConfirm={async (note, reasonCode, subChoice) => {
          const action = asking;
          if (!action) return false;

          const ok = await perform(action, note, reasonCode, subChoice);
          if (ok) setAsking(null);
          return ok;
        }}
      />
    </div>
  );
}

/** The reason dialog's inputs, as the backend names them. */
const DIALOG_FIELDS = ["note", "reason", "reason_code", "follow_up_date"];

/** The dialog knows one `return`; the row distinguishes two. */
const DIALOG_ACTION: Partial<Record<RowAction, ReasonAction>> = {
  decline: "decline",
  approve: "approve",
  reject: "reject",
  send_back: "return",
  return: "return",
  close: "close",
  reopen: "reopen",
  cancel: "cancel",
};
