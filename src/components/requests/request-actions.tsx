"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Alert, App, Button, Input, Modal, Space, Tooltip } from "antd";
import {
  assignRequest,
  changeReceiver,
  transferRequest,
  cancelRequest,
  closeRequest,
  advanceRequest,
  completeRequest,
  decideCase,
  holdRequest,
  receiveRequest,
  resubmitRequest,
  resumeRequest,
  returnRequest,
  saveDraft,
  submitRequest,
} from "@/lib/api/client-requests";
import { failureText } from "@/lib/api/client";
import type { CodedLabel, FlowMoves, OrgUnitShape } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { SearchSelect } from "@/components/ui/search-select";
import {
  ReasonDialog,
  type ReasonAction,
} from "@/components/requests/reason-dialog";
import {
  ReceiverPicker,
  type PickablePerson,
  type ReceiverChoice,
} from "@/components/requests/receiver-picker";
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
    /** Required checklist sub requests not yet raised; blocks "ทำเสร็จแล้ว". */
    missingSubRequests?: number;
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
     * the holder's `assign`, or a requester choosing again after "ส่งผิดคน".
     */
    directory?: {
      readonly units: readonly OrgUnitShape[];
      readonly people: readonly PickablePerson[];
    } | null;
    requesterId?: string;
    /** Whoever is responsible now — not somebody to hand the work to. */
    holderUserId?: string | null;
    /** Returned as sent to the wrong person: nobody and no team is left on it. */
    needsNewReceiver?: boolean;
    /** The requester's edits the viewer has not acknowledged; asked about before "ทำเสร็จแล้ว". */
    unreadEdits?: number;
  };
  readonly session: Session | null;
}) {
  // antd's `message` from context, so it inherits the app theme.
  const { message, modal } = App.useApp();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Which reason dialog is open, if any. */
  const [asking, setAsking] = useState<ReasonAction | null>(null);
  /** The receiver picker a draft needs before it can be submitted. */
  const [picking, setPicking] = useState(false);
  const [receiver, setReceiver] = useState<string | undefined>();
  /** The new receiver a request returned as "ส่งผิดคน" needs before it goes again. */
  const [choosing, setChoosing] = useState(false);
  const [newReceiver, setNewReceiver] = useState<ReceiverChoice>({});
  /** The hand-on dialog: a head's transfer or the holder's assign. */
  const [handingOn, setHandingOn] = useState<HandOnMode | null>(
    null,
  );

  // Offered moves come from the backend's `availableActions` — the table `assertMayAct` enforces.
  const offered = offeredActions(request.available_actions, session);

  async function run(
    name: string,
    action: () => Promise<{
      ok: boolean;
      message?: string;
      details?: { field: string; reason: string }[];
    }>,
  ) {
    setBusy(name);
    setError(null);

    const result = await action();

    setBusy(null);

    if (result.ok) {
      void message.success(messages.requestDetail.actionDone);
      router.refresh();
    } else {
      // `REQ_FIELD_MISSING` names each missing field in `details`; without them
      // the requester reads "ไม่ครบ" and cannot tell which one.
      const text = failureText(result);
      setError(text);
      // A toast too: the inline alert sits behind an open dialog.
      void message.error(text);
    }
    return result.ok;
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
        onClick={() =>
          request.needsNewReceiver
            ? setChoosing(true)
            : void run("resubmit", () => resubmitRequest(request.id))
        }
      >
        {request.needsNewReceiver
          ? messages.requestDetail.chooseNewReceiver
          : messages.requestDetail.resubmit}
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
          onClick={() =>
            void run("advance", () => advanceRequest(request.id, target))
          }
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
            void modal.confirm({
              title: messages.requestDetail.flow.confirmCloseTitle,
              content: messages.requestDetail.flow.confirmCloseBody,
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

  /*
    Raising a child from here rather than from the blank form: the parent is
    the context, and a child created without it would not hold the parent
    open — which is the whole point of splitting the work.
  */
  // "Carries the work while in progress": `complete` on v1; a v2 flow retires
  // that verb, so there the same person is the one offered `advance`.
  const carriesWork =
    offered.has("complete") ||
    (isV2 && request.status === "in_progress" && offered.has("advance"));
  if (carriesWork && offered.has("create_child")) {
    actions.push(
      <Link key="child" href={`${ROUTES.newRequest}?parent=${request.id}`}>
        <Button>{messages.requestDetail.addChild}</Button>
      </Link>,
    );
  }

  // On a flow, "ทำเสร็จแล้ว" belongs to the last step only.
  if (offered.has("complete") && (!moves || moves.is_last)) {
    actions.push(
      ...(request.hasReceiverForm
        ? []
        : [
            <Tooltip
              key="complete"
              title={
                request.missingSubRequests
                  ? messages.requestDetail.completeBlockedBySubRequests
                  : null
              }
            >
              <Button
                type="primary"
                loading={busy === "complete"}
                disabled={Boolean(request.missingSubRequests)}
                onClick={() => {
                  const complete = () =>
                    run("complete", () => completeRequest(request.id));
                  if (!request.unreadEdits) {
                    void complete();
                    return;
                  }
                  const m = messages.requestDetail.edit;
                  void modal.confirm({
                    title: m.confirmCompleteTitle,
                    content: m.confirmCompleteBody(request.unreadEdits),
                    okText: m.confirmCompleteOk,
                    cancelText: m.close,
                    onOk: complete,
                  });
                }}
              >
                {messages.requestDetail.complete}
              </Button>
            </Tooltip>,
          ]),
    );
  }

  /*
    17 ธ.ค. 2569 — a head hands the team's work to a member; the holder hands it
    on. `assign` was served by the backend and rendered by nobody until now.
  */
  if (offered.has("transfer")) {
    actions.push(
      <Button key="transfer" onClick={() => setHandingOn("transfer")}>
        {messages.requestDetail.transfer}
      </Button>,
    );
  }

  if (offered.has("assign")) {
    actions.push(
      <Button key="assign" onClick={() => setHandingOn("assign")}>
        {messages.requestDetail.assign}
      </Button>,
    );
  }

  // The requester's own: not beside "เลือกผู้รับใหม่แล้วยื่น", which already asks.
  if (offered.has("change_receiver") && !request.needsNewReceiver) {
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
      <Button key="close" type="primary" onClick={() => setAsking("close")}>
        {messages.requestDetail.close}
      </Button>,
    );
  }

  // H2.2 ข้อ 6 — cancel; since A1 it also closes an open approval case.
  if (offered.has("cancel")) {
    actions.push(
      <Button key="cancel" danger onClick={() => setAsking("cancel")}>
        {messages.requestDetail.cancel}
      </Button>,
    );
  }

  if (!actions.length && !error) return null;

  return (
    // Phones: a bar pinned to the bottom, so the next move is always in reach.
    <div className="space-y-2 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-t max-md:border-black/10 max-md:bg-white max-md:p-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
      {error && <Alert type="error" showIcon title={error} />}
      {actions.length > 0 && <Space wrap>{actions}</Space>}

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

      <Modal
        open={choosing}
        title={messages.requestDetail.chooseNewReceiver}
        okText={messages.requestDetail.resubmit}
        confirmLoading={busy === "resubmit"}
        okButtonProps={{
          disabled: !newReceiver.teamId && !newReceiver.personId,
        }}
        onCancel={() => setChoosing(false)}
        onOk={async () => {
          const ok = await run("resubmit", async () => {
            // Saved first: submit reads the receiver from the row.
            const saved = await changeReceiver(request.id, {
              receiver_user_id: newReceiver.personId,
              receiver_org_unit_id: newReceiver.teamId,
            });
            return saved.ok ? resubmitRequest(request.id) : saved;
          });
          if (ok) setChoosing(false);
        }}
      >
        {error && <Alert type="error" showIcon title={error} className="mb-3!" />}
        <p className="mb-3 text-gray-500">
          {messages.requestDetail.chooseNewReceiverHint}
        </p>
        <ReceiverPicker
          units={request.directory?.units ?? []}
          people={request.directory?.people ?? []}
          value={newReceiver}
          onChange={setNewReceiver}
          exclude={[request.requesterId]}
          personRequired={false}
        />
      </Modal>

      <HandOnDialog
        // A fresh dialog per opening: it starts on the request's current team.
        key={handingOn ?? "closed"}
        requestId={request.id}
        mode={handingOn}
        queued={request.status === "submitted"}
        returned={request.status === "returned"}
        choices={request.handOnChoices ?? []}
        directory={request.directory ?? null}
        currentTeamId={request.receiverOrgUnitId ?? undefined}
        exclude={[request.holderUserId, request.requesterId]}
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
        offerWrongReceiver
        onCancel={() => setAsking(null)}
        onConfirm={async (note, reasonCode, wrongReceiver) => {
          const action = asking;
          if (!action) return false;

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
                      wrong_receiver: wrongReceiver || undefined,
                    });
              case "hold":
                return holdRequest(request.id, { reason: note });
              case "close":
                return closeRequest(request.id, note || undefined);
              case "cancel":
              default:
                return cancelRequest(request.id, { reason: note });
            }
          });
          if (ok) setAsking(null);
          return ok;
        }}
      />
    </div>
  );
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
 * the chosen person becomes the receiver and accepts it themselves; after, the
 * assignee — the hint says which, so nobody expects work to have started.
 */
export function HandOnDialog({
  requestId,
  mode,
  queued,
  returned,
  choices,
  directory,
  currentTeamId,
  exclude,
  onClose,
  onDone,
}: {
  readonly requestId: string;
  readonly mode: HandOnMode | null;
  /** Still `submitted`: the chosen person becomes the receiver. */
  readonly queued: boolean;
  /** Back with the requester: choosing does not send it, "ยื่นใหม่" does. */
  readonly returned: boolean;
  /** `transfer`: the receiving team. */
  readonly choices: readonly { id: string; label: string }[];
  /** `assign`: the whole company. */
  readonly directory: {
    readonly units: readonly OrgUnitShape[];
    readonly people: readonly PickablePerson[];
  } | null;
  readonly currentTeamId?: string;
  readonly exclude: readonly (string | null | undefined)[];
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const [person, setPerson] = useState<string | undefined>();
  const [team, setTeam] = useState<string | undefined>(currentTeamId);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The requester may name a team alone, as when raising it.
  const ready = Boolean(person || (mode === "change_receiver" && team));

  function close() {
    setPerson(undefined);
    setNote("");
    setError(null);
    onClose();
  }

  async function submit() {
    if (!ready || !mode) return;

    setBusy(true);
    setError(null);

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
            })
          : await assignRequest(requestId, {
              assignee_user_id: person ?? "",
              receiver_org_unit_id: team,
              note: remark,
            });

    setBusy(false);

    if (result.ok) {
      setPerson(undefined);
      setNote("");
      onDone();
    } else setError(failureText(result));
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
        : messages.requestDetail.assignHintWorking;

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
      {error && <Alert type="error" showIcon title={error} className="mb-3!" />}
      <p className="mb-2 text-gray-500">{hint}</p>

      {mode === "assign" || mode === "change_receiver" ? (
        <ReceiverPicker
          units={directory?.units ?? []}
          people={directory?.people ?? []}
          value={{ teamId: team, personId: person }}
          onChange={(next) => {
            setTeam(next.teamId);
            setPerson(next.personId);
          }}
          exclude={exclude}
          personRequired={mode === "assign"}
        />
      ) : choices.length ? (
        <SearchSelect
          className="w-full"
          value={person}
          onChange={setPerson}
          placeholder={messages.requestDetail.assignPlaceholder}
          options={choices.map((choice) => ({
            value: choice.id,
            label: choice.label,
          }))}
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          title={messages.requestDetail.handOnNoCandidates}
        />
      )}

      <Input.TextArea
        className="mt-3"
        rows={2}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder={messages.requestDetail.handOnNote}
      />
    </Modal>
  );
}
