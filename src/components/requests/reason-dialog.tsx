"use client";

import { useState } from "react";
import { Button, Checkbox, DatePicker, Drawer, Grid, Input, Modal } from "antd";
import Text from "antd/es/typography/Text";
import dayjs from "dayjs";
import type { CodedLabel, SubRequestChoice, SubRequestSummary } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { SearchSelect } from "@/components/ui/search-select";
import { NO_ERRORS, type FieldErrors } from "@/components/requests/field-errors";
import { FieldError } from "@/components/requests/request-form";
import { SubRequestNotice } from "@/components/requests/sub-request-notice";

/**
 * The confirm dialog every state-changing move goes through.
 *
 * Lifted out of `request-actions.tsx` on 4 ก.ย. 2569, when the same buttons
 * appeared in the list rows of งานค้างของฉัน and งานทั้งหมด. A second copy
 * would drift: the note is mandatory for every action but `close`, and a copy
 * that forgot it would fire and report `VALIDATION_FAILED` afterwards.
 */

/** The moves that ask for a reason before they happen. */
export type ReasonAction =
  | "approve"
  | "reject"
  | "return"
  | "hold"
  | "decline"
  | "cancel"
  | "close"
  | "reopen";

/** Only closing may be done without saying anything — see `CloseRequestDto`. */
const OPTIONAL_NOTE: ReadonlySet<ReasonAction> = new Set(["close"]);

const ACTION_TITLE: Record<ReasonAction, string> = {
  approve: messages.requestDetail.approve,
  reject: messages.requestDetail.reject,
  return: messages.requestDetail.returnToRequester,
  hold: messages.requestDetail.hold,
  decline: messages.requestDetail.decline,
  cancel: messages.requestDetail.cancel,
  close: messages.requestDetail.close,
  reopen: messages.requestDetail.reopen,
};

/**
 * Asks for the reason before the move, not after it.
 *
 * The backend refuses every one of these without a note — approvals included
 * since 1 Sep 2026 — so a button that fired first and reported `VALIDATION_
 * FAILED` afterwards would be teaching the rule through an error message.
 */
export function ReasonDialog({
  action,
  busy,
  reasons,
  returnToRequester,
  returnLabel,
  approveNoteOptional = false,
  subRequests,
  errors = NO_ERRORS,
  onCancel,
  onConfirm,
}: {
  readonly action: ReasonAction | null;
  readonly busy: boolean;
  /**
   * REQ-04's standard bounce causes, from the type. Only `return` uses them.
   *
   * Empty means the type declares none: the picker is not shown and the remark
   * alone carries the reason (17 ธ.ค. 2569). Until then an empty list blocked
   * the return outright, so a type nobody had configured could never be sent
   * back.
   */
  readonly reasons: readonly CodedLabel[];
  /**
   * Whether "ตีกลับ" sends the request back to its requester (`REQ-04`) or
   * merely returns the approval decision to the doing team.
   *
   * The two are different endpoints with different rules, and only the first
   * asks for a coded reason.
   */
  readonly returnToRequester: boolean;
  /** Overrides the `return` title, e.g. who a send-back goes to. */
  readonly returnLabel?: string;
  /** The approval level lets `approve` go without a note. */
  readonly approveNoteOptional?: boolean;
  /**
   * What is open under the request: `close` warns about it, `cancel` asks what
   * becomes of it. `null` — it could not be loaded (`close` only).
   */
  readonly subRequests?: SubRequestSummary | null;
  /** What the server refused, under the input it names (`note` or `reason` is the remark). */
  readonly errors?: FieldErrors;
  readonly onCancel: () => void;
  /** Resolves true on success; the dialog keeps what was typed until then. */
  readonly onConfirm: (
    note: string,
    reasonCode?: string,
    subRequests?: SubRequestChoice,
    /** `hold` only: วันติดตาม, `YYYY-MM-DD`. */
    followUpDate?: string,
  ) => boolean | Promise<boolean>;
}) {
  const screens = Grid.useBreakpoint();
  const [note, setNote] = useState("");
  const [reasonCode, setReasonCode] = useState<string | undefined>();
  const [cancelSubs, setCancelSubs] = useState(true);
  const [followUp, setFollowUp] = useState<string | undefined>();

  const optional = action
    ? OPTIONAL_NOTE.has(action) || (action === "approve" && approveNoteOptional)
    : false;
  /*
    Returning a request to its requester needs a code as well as a remark when
    the type declares a list: REQ-04 exists so "why do requests bounce?" can be
    counted, and free text alone cannot be. A type without a list is returned
    on the remark alone — the server asks for no code then. Returning a
    *decision* is a different move — it goes through the approval case, which
    asks only for the remark.
  */
  const needsReason = action === "return" && returnToRequester && reasons.length > 0;
  // A hold names the day it is looked at again (28 ธ.ค. 2569).
  const needsFollowUp = action === "hold";
  // Finished ones and those another module holds stay whatever is chosen.
  const cancellable =
    action === "cancel"
      ? (subRequests?.open ?? []).filter((sub) => !sub.cancelBlocked).length
      : 0;
  const ready =
    (optional || note.trim().length > 0) &&
    (!needsReason || Boolean(reasonCode)) &&
    (!needsFollowUp || Boolean(followUp));

  function reset() {
    setNote("");
    setReasonCode(undefined);
    setCancelSubs(true);
    setFollowUp(undefined);
  }

  const noteError = errors.note ?? errors.reason;

  const title =
    action === "return" && returnLabel ? returnLabel : action ? ACTION_TITLE[action] : "";

  function cancel() {
    reset();
    onCancel();
  }

  async function confirm() {
    const choice = cancelSubs ? "cancel" : "keep";
    if (
      await onConfirm(
        note,
        reasonCode,
        cancellable ? choice : undefined,
        needsFollowUp ? followUp : undefined,
      )
    ) {
      reset();
    }
  }

  // "ยกเลิก" beside "ยกเลิกคำขอ" reads as the same button twice.
  const dismiss =
    action === "cancel" ? messages.requestDetail.subRequests.back : messages.org.confirmCancel;

  const content = (
    <>
      {action === "close" && subRequests !== undefined && (
        <div className="mb-3">
          <SubRequestNotice summary={subRequests} />
        </div>
      )}
      {needsReason && (
        <div className="mb-2">
          <Text strong className="mb-1 block">
            {messages.requestDetail.returnReasonLabel}
          </Text>
          <SearchSelect
            className="w-full"
            value={reasonCode}
            status={errors.reason_code ? "error" : undefined}
            onChange={(value) => setReasonCode(value as string)}
            placeholder={messages.requestDetail.returnReasonPlaceholder}
            options={reasons.map((reason) => ({
              value: reason.code,
              label: reason.name || reason.code,
            }))}
          />
          <FieldError text={errors.reason_code} />
        </div>
      )}

      {needsFollowUp && (
        <div className="mb-2">
          <Text strong className="mb-1 block">
            {messages.requestDetail.followUpDate} <Text type="danger">*</Text>
          </Text>
          <DatePicker
            className="w-full"
            format="DD/MM/YYYY"
            aria-label={messages.requestDetail.followUpDate}
            status={errors.follow_up_date ? "error" : undefined}
            value={followUp ? dayjs(followUp) : null}
            disabledDate={(day) => day.isBefore(dayjs(), "day")}
            onChange={(next) =>
              setFollowUp(next ? next.format("YYYY-MM-DD") : undefined)
            }
          />
          <FieldError text={errors.follow_up_date} />
          <Text type="secondary" className="mt-1 block text-xs">
            {messages.requestDetail.followUpHint}
          </Text>
        </div>
      )}

      <Input.TextArea
        rows={4}
        autoFocus
        value={note}
        status={noteError ? "error" : undefined}
        onChange={(event) => setNote(event.target.value)}
        placeholder={
          optional
            ? messages.requestDetail.noteOptional
            : messages.requestDetail.reasonLabel
        }
      />
      <FieldError text={noteError} />
      {!optional && !note.trim() && (
        <Text type="secondary" className="mt-1 block text-xs">
          {messages.requestDetail.reasonRequired}
        </Text>
      )}

      {cancellable > 0 && (
        <Checkbox
          className="mt-3!"
          checked={cancelSubs}
          onChange={(event) => setCancelSubs(event.target.checked)}
        >
          {messages.requestDetail.subRequests.cancelToo(cancellable)}
        </Checkbox>
      )}
    </>
  );

  // Phones get a bottom sheet: a centred modal leaves the keyboard covering the note.
  if (!screens.md) {
    return (
      <Drawer
        open={Boolean(action)}
        placement="bottom"
        size="auto"
        title={title}
        onClose={cancel}
        destroyOnHidden
        footer={
          <div className="flex gap-2">
            <Button block onClick={cancel}>
              {dismiss}
            </Button>
            <Button
              block
              type="primary"
              loading={busy}
              disabled={!ready}
              onClick={() => void confirm()}
            >
              {title}
            </Button>
          </div>
        }
      >
        {content}
      </Drawer>
    );
  }

  return (
    <Modal
      open={Boolean(action)}
      title={title}
      okText={title}
      cancelText={dismiss}
      confirmLoading={busy}
      okButtonProps={{ disabled: !ready }}
      onCancel={cancel}
      onOk={confirm}
      destroyOnHidden
    >
      {content}
    </Modal>
  );
}
