"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Alert, App, Button, Checkbox, Input, Modal, Space } from "antd";
import {
  assignRequest,
  changeReceiver,
  transferRequest,
  cancelRequest,
  closeRequest,
  advanceRequest,
  completeRequest,
  decideCase,
  declineRequest,
  getSubRequestSummary,
  holdRequest,
  receiveRequest,
  reopenRequest,
  resubmitRequest,
  resumeRequest,
  returnRequest,
  saveDraft,
  submitRequest,
} from "@/lib/api/client-requests";
import {
  NO_ERRORS,
  problemsOf,
  toastOf,
  type Failure,
  type FieldErrors,
} from "@/components/requests/field-errors";
import {
  useReportFailure,
  type FailurePlace,
} from "@/components/requests/request-failure-context";
import { useFieldErrors } from "@/components/requests/use-field-errors";
import type {
  CodedLabel,
  FlowMoves,
  OpenSubRequest,
  OrgUnitShape,
  SubRequestChoice,
  SubRequestSummary,
} from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { SearchSelect } from "@/components/ui/search-select";
import {
  ReasonDialog,
  type ReasonAction,
} from "@/components/requests/reason-dialog";
import {
  ReceiverPicker,
  type PickablePerson,
} from "@/components/requests/receiver-picker";
import { FieldError } from "@/components/requests/request-form";
import { useSubRequestCheck } from "@/components/requests/sub-request-notice";
import { ROUTES } from "@/lib/routes";
import type { Session } from "@/lib/session-shape";
import { offeredActions } from "@/components/requests/action-permissions";

/**
 * What this person can do to this ticket, right now.
 *
 * A request moves by hand, not by time: it waits for its receiver to accept
 * it, for the work to be declared finished, and for the requester to accept
 * the result. Each of those is a button, and each is shown only to the person
 * whose turn it is — a "รับเรื่อง" button offered to somebody who is not the
 * receiver is a button that answers 403.
 *
 * The backend re-checks every one of these; hiding a control is convenience,
 * never access control (ROLE-01).
 */
export function RequestActions({
  request,
  session,
}: {
  readonly request: {
    id: string;
    status: string;
    /** From the backend's `availableActions` — see `offeredActions`. */
    available_actions?: string[];
    /** The open approval case, when the request is waiting on a decision. */
    approvalCaseId?: string | null;
    /** The type asks the receiver for a form — see `ReceiverForm`. */
    hasReceiverForm?: boolean;
    /**
     * REQ-04 — the bounce causes this request may be returned with, taken from
     * the snapshot it was raised under so the picker offers exactly what the
     * server will accept.
     */
    returnReasons?: readonly CodedLabel[];
    /** Where the step flow may go from here; null when the type has no flow. */
    flowMoves?: FlowMoves | null;
    /** Step code → name, for labelling the step buttons. */
    stepNames?: Readonly<Record<string, string>>;
    /** The open case's subject, e.g. `request:X:pre`. */
    approvalStage?: string | null;
    /** The current approval level lets an approval go without a note. */
    approveNoteOptional?: boolean;
    /**
     * A draft with nobody to hand it to — set when another screen raised it
     * (PRA from a quotation, SOLA from a Solution) for a type whose team has
     * no ผู้รับเรื่องประจำ. The requester picks one here before it goes.
     */
    receiverChoices?: readonly { id: string; label: string }[] | null;
    /** The receiving team; a draft with one may go to its queue unnamed (17 ธ.ค. 2569). */
    receiverOrgUnitId?: string | null;
    /**
     * Who a head may `transfer` the work to — the receiving team's members;
     * null when it is not offered.
     */
    handOnChoices?: readonly { id: string; label: string }[] | null;
    /**
     * The whole company and its chart, when somebody is to be chosen from it:
     * the holder's `assign`, or the requester's `change_receiver`.
     */
    directory?: {
      readonly units: readonly OrgUnitShape[];
      readonly people: readonly PickablePerson[];
    } | null;
    requesterId?: string;
    /** Whoever is responsible now — not somebody to hand the work to. */
    holderUserId?: string | null;
    /** The team those pickers open on: the request's, or its holder's own. */
    pickerTeamId?: string;
    /** The requester's edits the viewer has not acknowledged; asked about before "ทำเสร็จแล้ว". */
    unreadEdits?: number;
  };
  readonly session: Session | null;
}) {
  // antd's `message` from context, so it inherits the app theme.
  const { message, modal } = App.useApp();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const reportFailure = useReportFailure();
  /** What the server refused in the reason dialog that is open. */
  const [askErrors, setAskErrors] = useState<FieldErrors>(NO_ERRORS);
  /** Which reason dialog is open, if any. */
  const [asking, setAsking] = useState<ReasonAction | null>(null);
  /** The receiver picker a draft needs before it can be submitted. */
  const [picking, setPicking] = useState(false);
  const [receiver, setReceiver] = useState<string | undefined>();
  /** The hand-on dialog: a head's transfer or the holder's assign. */
  const [handingOn, setHandingOn] = useState<HandOnMode | null>(
    null,
  );
  /** What is open under this request, as of opening a dialog that asks; null = not loaded. */
  const [subRequests, setSubRequests] = useState<SubRequestSummary | null>(null);
  const checkSubRequests = useSubRequestCheck();

  // Offered moves come from the backend's `availableActions` — the table `assertMayAct` enforces.
  const offered = offeredActions(request.available_actions, session);

  async function run(
    name: string,
    action: () => Promise<{ ok: boolean } & Failure>,
    done: () => string = () => messages.requestDetail.actionDone,
  ) {
    setBusy(name);
    setAskErrors(NO_ERRORS);

    const result = await action();

    setBusy(null);

    if (result.ok) {
      void message.success(done());
      router.refresh();
    } else refuse(name, result);
    return result.ok;
  }

  /** One message, and each problem at its field: in the dialog, or in the card that has it. */
  function refuse(name: string, result: Failure) {
    const problems = problemsOf(result);
    const inDialog = problems.filter((one) => DIALOG_FIELDS.includes(one.key));
    setAskErrors(
      Object.fromEntries(inDialog.map((one) => [one.key, one.text])),
    );
    const shown = [
      ...inDialog.map((one) => one.key),
      ...reportFailure(problems, CORRECTED_AT[name] ?? []),
    ];
    void message.error({
      content: toastOf(result, problems, (key) => shown.includes(key)),
      duration: shown.length ? 5 : 8,
    });
    // The page is showing what the request said before somebody edited or moved it.
    if (OUTDATED.includes(result.code ?? "")) router.refresh();
  }

  /** The sub-request warning first, then the move; the button spins meanwhile. */
  async function checking(
    name: string,
    ask: Omit<Parameters<typeof checkSubRequests>[0], "requestId">,
  ) {
    setBusy(name);
    await checkSubRequests({ requestId: request.id, ...ask });
    setBusy(null);
  }

  /** Says how many went along, and how many stayed because they could not. */
  async function cancelWithSubRequests(reason: string, choice?: SubRequestChoice) {
    let done: string = messages.requestDetail.actionDone;
    return run(
      "cancel",
      async () => {
        const result = await cancelRequest(request.id, {
          reason,
          sub_requests: choice,
        });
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

  /** Loads what is open first; cancelling cannot ask about a list it does not have. */
  async function openWithSubRequests(name: string, open: () => void) {
    setBusy(name);
    const result = await getSubRequestSummary(request.id);
    setBusy(null);
    setSubRequests(result.ok ? result.data : null);

    if (!result.ok && name === "cancel") {
      void message.error(messages.requestDetail.subRequests.cancelLoadFailed);
      return;
    }
    open();
  }

  const actions: React.ReactNode[] = [];

  /*
    A draft raised by another screen lands here with no form to send it from,
    and a returned request had no way back in at all — `submit` and `resubmit`
    were offered by the backend and rendered by nobody.
  */
  if (offered.has("submit")) {
    actions.push(
      <Button
        key="submit"
        type="primary"
        loading={busy === "submit"}
        onClick={() =>
          request.receiverChoices
            ? setPicking(true)
            : void run("submit", () => submitRequest(request.id))
        }
      >
        {messages.requestDetail.submit}
      </Button>,
    );
  }

  if (offered.has("resubmit")) {
    actions.push(
      <Button
        key="resubmit"
        type="primary"
        loading={busy === "resubmit"}
        onClick={() => void run("resubmit", () => resubmitRequest(request.id))}
      >
        {messages.requestDetail.resubmit}
      </Button>,
    );
  }

  if (offered.has("receive")) {
    actions.push(
      <Button
        key="receive"
        type="primary"
        loading={busy === "receive"}
        onClick={() => void run("receive", () => receiveRequest(request.id))}
      >
        {messages.requestDetail.receive}
      </Button>,
    );
  }

  // Beside รับเรื่อง: work handed to this person mid-way may also be refused.
  if (offered.has("decline")) {
    actions.push(
      <Button key="decline" onClick={() => setAsking("decline")}>
        {messages.requestDetail.decline}
      </Button>,
    );
  }

  const moves = request.flowMoves ?? null;
  // Before the work a send-back goes to the requester; after it, or out of a step, to the team.
  const sendBackLabel =
    request.status === "pending_approval" && request.approvalStage
      ? request.approvalStage.endsWith(":pre")
        ? messages.requestDetail.sendBackToRequester
        : messages.requestDetail.sendBackToTeam
      : undefined;
  const stepName = (code: string) => request.stepNames?.[code] ?? code;

  const isV2 = moves?.schema_version === 2;

  if (offered.has("advance") && moves) {
    // v2: a `submitted` step goes forward by "รับเรื่อง"; `advance` only sends it back.
    if (moves.forward && !(isV2 && moves.scope === "submitted")) {
      const target = moves.forward;
      actions.push(
        <Button
          key="advance"
          type="primary"
          loading={busy === "advance"}
          onClick={() => {
            const advance = () =>
              run("advance", () => advanceRequest(request.id, target));
            // Only a step with a checklist has anything to be reminded of.
            if (!moves.checklist.length) {
              void advance();
              return;
            }
            void checking("advance", {
              step: moves.current,
              title: messages.requestDetail.flow.advance(stepName(target)),
              onOk: advance,
            });
          }}
        >
          {moves.requires_approval
            ? messages.requestDetail.flow.advanceForApproval(stepName(target))
            : messages.requestDetail.flow.advance(stepName(target))}
        </Button>,
      );
    }
    if (isV2 && moves.is_last && !moves.forward) {
      actions.push(
        <Button
          key="confirm-close"
          type="primary"
          loading={busy === "advance"}
          onClick={() =>
            void checking("advance", {
              title: messages.requestDetail.flow.confirmCloseTitle,
              body: messages.requestDetail.flow.confirmCloseBody,
              onOk: () => run("advance", () => advanceRequest(request.id, "END")),
            })
          }
        >
          {messages.requestDetail.flow.confirmClose}
        </Button>,
      );
    }
    for (const target of moves.backward) {
      actions.push(
        <Button
          key={`back-${target}`}
          onClick={() =>
            void modal.confirm({
              title: messages.requestDetail.flow.backConfirm(stepName(target)),
              content: messages.requestDetail.flow.backConfirmBody,
              onOk: () =>
                run("advance", () => advanceRequest(request.id, target)),
            })
          }
        >
          {messages.requestDetail.flow.back(stepName(target))}
        </Button>,
      );
    }
  }

  // Raised from here rather than from the blank form: the parent is the context.
  // Who may, and until when, is the server's (`create_child`, 24 ธ.ค. 2569).
  if (offered.has("create_child")) {
    actions.push(
      <Link key="child" href={`${ROUTES.newRequest}?parent=${request.id}`}>
        <Button>{messages.requestDetail.addChild}</Button>
      </Link>,
    );
  }

  // On a flow, "ทำเสร็จแล้ว" belongs to the last step only.
  if (offered.has("complete") && (!moves || moves.is_last) && !request.hasReceiverForm) {
    actions.push(
      <Button
        key="complete"
        type="primary"
        loading={busy === "complete"}
        onClick={() =>
          void checking("complete", {
            title: messages.requestDetail.complete,
            unreadEdits: request.unreadEdits,
            onOk: () => run("complete", () => completeRequest(request.id)),
          })
        }
      >
        {messages.requestDetail.complete}
      </Button>,
    );
  }

  /*
    17 ธ.ค. 2569 — a head hands the team's work to a member; the holder hands it
    on. `assign` was served by the backend and rendered by nobody until now.
  */
  if (offered.has("transfer")) {
    actions.push(
      <Button
        key="transfer"
        loading={busy === "transfer"}
        onClick={() =>
          void openWithSubRequests("transfer", () => setHandingOn("transfer"))
        }
      >
        {messages.requestDetail.transfer}
      </Button>,
    );
  }

  if (offered.has("assign")) {
    actions.push(
      <Button
        key="assign"
        loading={busy === "assign"}
        onClick={() =>
          void openWithSubRequests("assign", () => setHandingOn("assign"))
        }
      >
        {messages.requestDetail.assign}
      </Button>,
    );
  }

  // The requester's own, decided by the status alone (`available-actions.ts`).
  if (offered.has("change_receiver")) {
    actions.push(
      <Button
        key="change-receiver"
        onClick={() => setHandingOn("change_receiver")}
      >
        {messages.requestDetail.changeReceiver}
      </Button>,
    );
  }

  if (offered.has("hold")) {
    actions.push(
      <Button key="hold" onClick={() => setAsking("hold")}>
        {messages.requestDetail.hold}
      </Button>,
    );
  }

  if (offered.has("resume")) {
    actions.push(
      <Button
        key="resume"
        loading={busy === "resume"}
        onClick={() => void run("resume", () => resumeRequest(request.id))}
      >
        {messages.requestDetail.resume}
      </Button>,
    );
  }

  /*
    H2.2 ข้อ 4 — the decision is taken on the request itself, not in a separate
    queue. The approver is looking at what they are approving, which is the one
    place the form, the documents and the chain are all on screen.
  */
  if (offered.has("approve")) {
    actions.push(
      <Button key="approve" type="primary" onClick={() => setAsking("approve")}>
        {messages.requestDetail.approve}
      </Button>,
    );
  }
  if (offered.has("reject")) {
    actions.push(
      <Button key="reject" danger onClick={() => setAsking("reject")}>
        {messages.requestDetail.reject}
      </Button>,
    );
  }
  // `send_back` (approver) and `return` (carrier) never overlap: one needs pending_approval, the other not.
  if (offered.has("send_back") || offered.has("return")) {
    actions.push(
      <Button key="send-back" onClick={() => setAsking("return")}>
        {sendBackLabel ?? messages.requestDetail.returnToRequester}
      </Button>,
    );
  }

  if (offered.has("close")) {
    actions.push(
      <Button
        key="close"
        type="primary"
        loading={busy === "close"}
        onClick={() =>
          void openWithSubRequests("close", () => setAsking("close"))
        }
      >
        {messages.requestDetail.close}
      </Button>,
    );
  }
  // The requester's other answer to finished work: it is not done.
  if (offered.has("reopen")) {
    actions.push(
      <Button key="reopen" onClick={() => setAsking("reopen")}>
        {messages.requestDetail.reopen}
      </Button>,
    );
  }

  // H2.2 ข้อ 6 — cancel; since A1 it also closes an open approval case.
  if (offered.has("cancel")) {
    actions.push(
      <Button
        key="cancel"
        danger
        loading={busy === "cancel"}
        onClick={() =>
          void openWithSubRequests("cancel", () => setAsking("cancel"))
        }
      >
        {messages.requestDetail.cancel}
      </Button>,
    );
  }

  if (!actions.length) return null;

  return (
    // Phones: a bar pinned to the bottom, so the next move is always in reach.
    <div className="space-y-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-t max-md:border-black/10 max-md:bg-white max-md:p-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
      <Space wrap>{actions}</Space>

      <Modal
        open={picking}
        title={messages.requestDetail.submitPickReceiver}
        onCancel={() => setPicking(false)}
        confirmLoading={busy === "submit"}
        okText={
          receiver || !request.receiverOrgUnitId
            ? messages.requestDetail.submit
            : messages.requestDetail.submitToTeam
        }
        // With a team, nobody named is a choice: the request waits in its queue.
        okButtonProps={{ disabled: !receiver && !request.receiverOrgUnitId }}
        onOk={async () => {
          if (!receiver && !request.receiverOrgUnitId) return;
          const ok = await run("submit", async () => {
            if (!receiver) return submitRequest(request.id);
            // The receiver is saved on the draft first: submit reads it from the row.
            const saved = await saveDraft(request.id, {
              receiver_user_id: receiver,
            });
            return saved.ok ? submitRequest(request.id) : saved;
          });
          if (ok) setPicking(false);
        }}
      >
        {request.receiverChoices?.length ? (
          <>
            <p className="mb-2 text-gray-500">
              {request.receiverOrgUnitId
                ? messages.requestDetail.submitPickReceiverOrTeam
                : messages.requestDetail.submitPickReceiverHint}
            </p>
            <SearchSelect
              className="w-full"
              value={receiver}
              onChange={setReceiver}
              allowClear
              placeholder={messages.requestForm.receiverPlaceholder}
              options={request.receiverChoices.map((person) => ({
                value: person.id,
                label: person.label,
              }))}
            />
          </>
        ) : (
          <Alert
            type="warning"
            showIcon
            title={messages.requestDetail.submitNoCandidates}
          />
        )}
      </Modal>

      <HandOnDialog
        // A fresh dialog per opening: it starts on the request's current team.
        key={handingOn ?? "closed"}
        requestId={request.id}
        mode={handingOn}
        queued={request.status === "submitted"}
        returned={request.status === "returned"}
        working={["in_progress", "on_hold"].includes(request.status)}
        choices={request.handOnChoices ?? []}
        directory={request.directory ?? null}
        currentTeamId={request.pickerTeamId}
        exclude={[request.holderUserId, request.requesterId]}
        // A v2 step of the requester's own hands on no work, so nothing goes along.
        subRequests={
          ["submitted", "in_progress", "on_hold"].includes(request.status)
            ? subRequests
            : EMPTY_SUMMARY
        }
        onClose={() => setHandingOn(null)}
        onDone={() => {
          setHandingOn(null);
          void message.success(messages.requestDetail.actionDone);
          router.refresh();
        }}
      />

      <ReasonDialog
        action={asking}
        busy={busy !== null}
        reasons={request.returnReasons ?? []}
        returnToRequester={request.status !== "pending_approval"}
        returnLabel={sendBackLabel}
        approveNoteOptional={request.approveNoteOptional}
        subRequests={subRequests}
        errors={askErrors}
        onCancel={() => {
          setAsking(null);
          setAskErrors(NO_ERRORS);
        }}
        onConfirm={async (note, reasonCode, subChoice, followUpDate) => {
          const action = asking;
          if (!action) return false;

          if (action === "cancel") {
            const done = await cancelWithSubRequests(note, subChoice);
            if (done) setAsking(null);
            return done;
          }

          const ok = await run(action, () => {
            switch (action) {
              case "approve":
              case "reject":
                return decideCase(request.approvalCaseId ?? "", {
                  decision: action === "approve" ? "approve" : "reject",
                  note,
                });
              case "return":
                return request.status === "pending_approval"
                  ? decideCase(request.approvalCaseId ?? "", {
                      decision: "return",
                      note,
                    })
                  : returnRequest(request.id, {
                      // `reason_code`, singular. This read `reason_codes: []`
                      // — a field the API has never had — so every return of a
                      // request that was not awaiting approval answered 400.
                      reason_code: reasonCode,
                      note,
                    });
              case "hold":
                return holdRequest(request.id, {
                  reason: note,
                  // The dialog does not confirm a hold without it.
                  follow_up_date: followUpDate ?? "",
                });
              case "decline":
                return declineRequest(request.id, { reason: note });
              case "close":
                return closeRequest(request.id, note || undefined);
              case "reopen":
              default:
                return reopenRequest(request.id, { reason: note });
            }
          });
          if (ok) setAsking(null);
          return ok;
        }}
      />
    </div>
  );
}

/** The reason dialog's inputs, as the backend names them. */
const DIALOG_FIELDS = ["note", "reason", "reason_code", "follow_up_date"];

/** Where on this page what a move lacks is filled in. */
const CORRECTED_AT: Readonly<Record<string, readonly FailurePlace[]>> = {
  submit: ["request", "documents"],
  resubmit: ["request", "documents"],
  advance: ["step", "documents"],
  complete: ["step"],
};

/** Refusals that say the page is behind; what was typed stays while it reloads. */
const OUTDATED = ["APV_VERSION_STALE", "CONFLICT", "REQ_STATE_INVALID"];

const EMPTY_SUMMARY: SubRequestSummary = { open: [], missing: [] };

const HAND_ON_FIELDS = [
  "assignee_user_id",
  "receiver_user_id",
  "receiver_org_unit_id",
];

/** Whether a sub-request may go to `person` — mirrors `moveRefusal` on the server. */
function mayMoveTo(sub: OpenSubRequest, person: string | undefined): boolean {
  if (sub.hasDisbursement) return false;
  return !person || ![...sub.workerIds, ...sub.approverIds].includes(person);
}

/**
 * Who is moving it: the receiving team's head, whoever holds the work, or the
 * requester sending it to somebody else.
 */
type HandOnMode = "transfer" | "assign" | "change_receiver";

/**
 * Hands the ticket to somebody else without changing its state (17 ธ.ค. 2569).
 *
 * One dialog for three verbs — `change_receiver` is the requester's, while
 * nobody has accepted it or once it came back (23 ธ.ค. 2569). Of the others, `transfer` is a head choosing who in the team holds
 * its work; `assign` is the holder passing it on, to anybody in the company —
 * picked by team and person as in the new-request form. Before anyone has received it
 * the chosen person becomes the receiver; after, the assignee. Either way they
 * press "รับเรื่อง" before working on it (28 ธ.ค. 2569), and the hint says so.
 */
export function HandOnDialog({
  requestId,
  mode,
  queued,
  returned,
  working,
  choices,
  directory,
  currentTeamId,
  exclude,
  subRequests,
  onClose,
  onDone,
}: {
  readonly requestId: string;
  readonly mode: HandOnMode | null;
  /** Still `submitted`: the chosen person becomes the receiver. */
  readonly queued: boolean;
  /** Back with the requester: choosing does not send it, "ยื่นใหม่" does. */
  readonly returned: boolean;
  /** Being worked on or on hold: the chosen person has to accept it first. */
  readonly working: boolean;
  /** `transfer`: the receiving team. */
  readonly choices: readonly { id: string; label: string }[];
  /** `assign`: the whole company. */
  readonly directory: {
    readonly units: readonly OrgUnitShape[];
    readonly people: readonly PickablePerson[];
  } | null;
  readonly currentTeamId?: string;
  readonly exclude: readonly (string | null | undefined)[];
  /** What is open under the request; null when it could not be loaded. */
  readonly subRequests: SubRequestSummary | null;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const [person, setPerson] = useState<string | undefined>();
  const [team, setTeam] = useState<string | undefined>(currentTeamId);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problems] = useFieldErrors((key) => HAND_ON_FIELDS.includes(key));

  /*
    The sub-requests the holder raised go along unless unticked (24 ธ.ค. 2569):
    left behind, only the person who just gave the work away could close them.
    One answer for all of them; what cannot go to the chosen person stays.
  */
  const [takeAlong, setTakeAlong] = useState(true);
  const movable =
    mode === "change_receiver"
      ? []
      : (subRequests?.open ?? []).filter((sub) => sub.movable);
  const able = movable.filter((sub) => mayMoveTo(sub, person));
  const moving = takeAlong ? able.map((sub) => sub.id) : [];

  // The requester may name a team alone, as when raising it.
  const ready = Boolean(person || (mode === "change_receiver" && team));

  function close() {
    setPerson(undefined);
    setNote("");
    problems.clear();
    setTakeAlong(true);
    onClose();
  }

  async function submit() {
    if (!ready || !mode) return;

    setBusy(true);
    problems.clear();

    const remark = note.trim() || undefined;
    const result =
      mode === "change_receiver"
        ? await changeReceiver(requestId, {
            receiver_user_id: person,
            receiver_org_unit_id: team,
            note: remark,
          })
        : mode === "transfer"
          ? await transferRequest(requestId, {
              assignee_user_id: person ?? "",
              note: remark,
              sub_request_ids: moving,
            })
          : await assignRequest(requestId, {
              assignee_user_id: person ?? "",
              receiver_org_unit_id: team,
              note: remark,
              sub_request_ids: moving,
            });

    setBusy(false);

    if (result.ok) {
      setPerson(undefined);
      setNote("");
      onDone();
    } else problems.show(result);
  }

  const hint =
    mode === "change_receiver"
      ? returned
        ? messages.requestDetail.changeReceiverHintReturned
        : messages.requestDetail.changeReceiverHintQueued
      : mode === "transfer"
      ? queued
        ? messages.requestDetail.transferHintQueued
        : messages.requestDetail.transferHintWorking
      : queued
        ? messages.requestDetail.assignHintQueued
        : working
          ? messages.requestDetail.assignHintWorking
          : messages.requestDetail.assignHintStep;

  return (
    <Modal
      open={mode !== null}
      title={
        mode === "transfer"
          ? messages.requestDetail.transferTitle
          : mode === "change_receiver"
            ? messages.requestDetail.changeReceiver
            : messages.requestDetail.assign
      }
      onCancel={close}
      onOk={() => void submit()}
      confirmLoading={busy}
      okButtonProps={{ disabled: !ready }}
    >
      <p className="mb-2 text-gray-500">{hint}</p>

      {mode === "assign" || mode === "change_receiver" ? (
        <ReceiverPicker
          units={directory?.units ?? []}
          people={directory?.people ?? []}
          value={{ teamId: team, personId: person }}
          onChange={(next) => {
            setTeam(next.teamId);
            setPerson(next.personId);
            problems.clear();
          }}
          errors={problems.errors}
          exclude={exclude}
          personRequired={mode === "assign"}
        />
      ) : choices.length ? (
        <>
          <SearchSelect
            className="w-full"
            value={person}
            status={problems.errors.assignee_user_id ? "error" : undefined}
            onChange={(next?: string) => {
              setPerson(next);
              problems.clear();
            }}
            placeholder={messages.requestDetail.assignPlaceholder}
            options={choices.map((choice) => ({
              value: choice.id,
              label: choice.label,
            }))}
          />
          <FieldError text={problems.errors.assignee_user_id} />
        </>
      ) : (
        <Alert
          type="warning"
          showIcon
          title={messages.requestDetail.handOnNoCandidates}
        />
      )}

      {mode !== "change_receiver" && subRequests === null && (
        <Alert
          className="mt-3!"
          type="warning"
          showIcon
          title={messages.requestDetail.subRequests.loadFailed}
        />
      )}
      {movable.length > 0 && (
        <Checkbox
          className="mt-3!"
          checked={takeAlong && able.length > 0}
          disabled={!able.length}
          onChange={(event) => setTakeAlong(event.target.checked)}
        >
          {messages.requestDetail.subRequests.moveToo(able.length, movable.length)}
        </Checkbox>
      )}

      <Input.TextArea
        className="mt-3!"
        rows={2}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={messages.requestDetail.handOnNote}
      />
    </Modal>
  );
}
