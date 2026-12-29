import { Fragment } from "react";
import {
  Alert,
  Card,
  Collapse,
  Steps,
  Tag,
  Tooltip,
} from "antd";
import Title from "antd/es/typography/Title";
import Text from "antd/es/typography/Text";
import Paragraph from "antd/es/typography/Paragraph";
import { getRequest, getRequestTree } from "@/lib/api/requests";
import type {
  FieldChange,
  FormSchema,
  FormSchemaProperty,
  RequestAttachment,
  RequestDetail,
  RequestPerson,
} from "@/lib/api/types";
import {
  booleanLabelsOf,
  fieldKindOf,
  fieldOrder,
  fieldWidthOf,
  isMultilineField,
  unraisedSubRequests,
} from "@/lib/api/types";
import { FIELD_GRID, FIELD_SPAN } from "@/components/requests/field-grid";
import { TypeInfoButton } from "@/components/requests/type-info-button";
import { PersonName } from "@/components/requests/person-name";
import { RequestActions } from "@/components/requests/request-actions";
import { RequestFailureProvider } from "@/components/requests/request-failure-context";
import { offeredActions } from "@/components/requests/action-permissions";
import { ReceiverForm } from "@/components/requests/receiver-form";
import { RequestComments } from "@/components/requests/request-comments";
import { RequestTimeline } from "@/components/requests/request-timeline";
import { RequestTreePanel } from "@/components/requests/request-tree";
import { RequestStepper } from "@/components/requests/request-stepper";
import { CurrentStepCard } from "@/components/requests/current-step-card";
import { DueBadge } from "@/components/requests/due-badge";
import { HandoverTag } from "@/components/requests/handover-tag";
import {
  dayText,
  isNeededByRequired,
  isSlaByNeededDate,
  neededByOf,
  withoutNeededBy,
} from "@/components/requests/needed-by";
import { ResponseClock, SeverityTag } from "@/components/requests/severity";
import { can, getSession, type Session } from "@/lib/session";
import {
  getPresalesRequestStatus,
  getSolutionForRequest,
} from "@/lib/api/presales";
import { getQuotationApproval } from "@/lib/api/pricing";
import { DiscountImpactCard } from "@/components/pricing/discount-impact-card";
import { PresalesStatusCard } from "@/components/presales/presales-status-card";
import { SolutionStartCard } from "@/components/presales/solution-start-card";
import {
  getContractRequestPackage,
  getDraftForRequest,
} from "@/lib/api/contracts";
import { ContractDraftCard } from "@/components/legal/contract-draft-card";
import { WorkOrderPanel } from "@/components/service/work-order-panel";
import { DisbursementPanel } from "@/components/disbursement/disbursement-panel";
import { ChatRecordContext } from "@/components/layout/chat/chat-record-context";
import { ContractRequestPackageCard } from "@/components/legal/contract-request-package-card";
import { messages } from "@/lib/messages";
import { nameWithEmployeeId, personPickLabel } from "@/lib/person-label";
import { getAllDirectoryUsers } from "@/lib/api/users";
import { getOrgUnitShapes } from "@/lib/api/org-units";
import { subtreeIds } from "@/lib/org/org-tree";
import { DraftAttachments } from "@/components/requests/draft-attachments";
import { STATUS_COLOR } from "@/components/requests/status";
import { EditBanner } from "@/components/requests/edit-banner";
import { RequestEditButton } from "@/components/requests/request-edit-button";
import {
  RequestFileList,
  WorkFileUpload,
} from "@/components/requests/request-files";
import {
  originalValues,
  pendingEdits,
  summarize,
  valueText,
  holderUserIdOf,
  viewerSideOf,
} from "@/components/requests/request-edits";

/** Where the requester edits after sending without a bounce (14 ธ.ค. 2569; รออนุมัติ 29 ธ.ค. 2569). */
const REQUESTER_LIVE = [
  "submitted",
  "in_progress",
  "on_hold",
  "pending_approval",
];
const FINISHED = ["approved", "rejected", "closed", "cancelled"];
/** Comments stop once a request is over (14 ธ.ค. 2569). */
const TERMINAL = ["rejected", "closed", "cancelled"];

/** Why a side's card offers no [แก้ไข], for the person who would otherwise edit it. */
function lockNote(status: string): string | null {
  if (status === "pending_approval") {
    return messages.requestDetail.edit.lockedPendingApproval;
  }
  return FINISHED.includes(status) || status === "completed"
    ? messages.requestDetail.edit.lockedFinished
    : null;
}

/**
 * The requester's documents: anything filed under a document code, anything
 * they uploaded, and rows from before `uploadedById` was read. The rest is the work's.
 */
function isRequesterFile(
  file: RequestAttachment,
  requesterId: string | undefined,
): boolean {
  return (
    file.docCode !== null ||
    !file.uploadedById ||
    file.uploadedById === requesterId
  );
}

/**
 * Thai date + time as §16 prints it: `23 ส.ค. 16:40 น.`
 *
 * Pinned to Bangkok: this runs on the server, whose zone is UTC, so the
 * approval chain read seven hours behind the timeline beside it (which the
 * browser formats in local time).
 */
function when(iso: string): string {
  const at = new Date(iso);

  return `${at.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  })} ${at.toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Bangkok",
  })} น.`;
}

/** One non-table answer as text: labelled booleans, Thai dates. Server-rendered, so the zone is pinned. */
/**
 * The answers on this request the viewer is not allowed to see.
 *
 * The masker deletes a withheld field, so absence alone cannot tell "hidden
 * from you" from "never filled in" — and every blank optional field used to
 * print as ••••••. A field is withheld only when it is declared sensitive for
 * this type and the viewer's role does not unmask it. Null when the session
 * predates `sensitive_fields_all`: then every absent field reads as withheld,
 * as before, rather than leaking nothing and printing "—" over a mask.
 */
function withheldFields(
  session: Session | null,
  typeCode: string | null | undefined,
): ReadonlySet<string> | null {
  const declared = session?.sensitive_fields_all;
  if (!declared || !typeCode) return null;

  const prefix = `request:${typeCode}.`;
  const visible = new Set(session.sensitive_fields_visible);

  return new Set(
    declared
      .filter((key) => key.startsWith(prefix) && !visible.has(key))
      .map((key) => key.slice(prefix.length)),
  );
}

function answerText(property: FormSchemaProperty, value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";

  const kind = fieldKindOf(property);

  if (kind === "boolean" && typeof value === "boolean") {
    const labels = booleanLabelsOf(property);
    return value ? labels.yes : labels.no;
  }

  if ((kind === "date" || kind === "datetime") && typeof value === "string") {
    // A bare date is a calendar day, not an instant: read it at UTC midnight so no zone shifts it.
    const at = new Date(kind === "date" ? `${value}T00:00:00Z` : value);
    if (Number.isNaN(at.getTime())) return value;

    const day = at.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: kind === "date" ? "UTC" : "Asia/Bangkok",
    });
    if (kind === "date") return day;

    return `${day} ${at.toLocaleTimeString("th-TH", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Bangkok",
    })} น.`;
  }

  return String(value);
}

/** What happened at a rung, read off the step's status (the stored decision is a verb). */
function stepOutcome(
  stepStatus: string,
  caseStatus: string | undefined,
): string {
  if (stepStatus === "skipped") return "";
  if (stepStatus === "approved") return messages.requestDetail.stepApproved;
  if (stepStatus === "rejected") return messages.requestDetail.stepRejected;
  if (stepStatus === "returned") return messages.requestDetail.stepReturned;
  if (caseStatus && caseStatus !== "pending")
    return messages.requestDetail.stepClosed;
  if (stepStatus === "pending") return messages.requestDetail.stepPending;

  return messages.requestDetail.stepWaiting;
}

/** antd `Steps` state for a rung. */
function stepState(
  stepStatus: string,
): "finish" | "error" | "process" | "wait" {
  if (stepStatus === "approved") return "finish";
  if (stepStatus === "rejected" || stepStatus === "returned") return "error";
  if (stepStatus === "pending") return "process";
  return "wait";
}

/**
 * Screen §16 หน้าที่ 4 — รายละเอียดคำขอ + ไทม์ไลน์.
 *
 * A server component: everything here is a read, and rendering on the server
 * is also what keeps SCOPE-04 honest — a masked `margin` never reaches the
 * browser at all, rather than being hidden by CSS over data that was sent
 * anyway.
 */
export default async function RequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [result, session, treeResult, presalesStatusResult] =
    await Promise.all([
      getRequest(id),
      getSession(),
      getRequestTree(id),
      // CD-298 — a "ขอ Solution" request shows its Pre-Sales status; any other answers "not one".
      getPresalesRequestStatus(id),
    ]);
  // CD-132 — Pre-Sales starts (or reopens) the Solution from its request.
  const solutionResult = can(session, "presales.solution.manage")
    ? await getSolutionForRequest(id)
    : null;
  // CD-146 — Legal drafts the contract on a contract request.
  const [draftResult, packageResult] = can(session, "legal.contract.read")
    ? await Promise.all([
        getDraftForRequest(id),
        // CD-145 — the deal's terms and scope, attached on submit
        getContractRequestPackage(id),
      ])
    : [null, null];

  if (!result.ok) {
    return (
      <Alert
        type="error"
        showIcon
        title={messages.common.loadError}
        description={result.error.message}
      />
    );
  }

  // An unreadable tree is not a reason to fail the page: the request itself is
  // what the reader came for, and an empty panel says "nothing under this".
  const tree = treeResult.ok
    ? treeResult.data
    : { parent: null, descendants: [] };

  const request = result.data;
  // CD-203 — a price approval shows what its discount does to the margin.
  const discountResult =
    request.refType === "quotation" &&
    (can(session, "approval.decide") ||
      can(session, "crm.sales.read") ||
      can(session, "crm.quotation.read"))
      ? await getQuotationApproval(request.id)
      : null;
  const approvalCase = request.approvalCases?.[0];
  const events = [...(request.events ?? [])].sort((a, b) => a.seq - b.seq);

  const currentStep = approvalCase?.steps.find(
    (step) => step.stepNo === approvalCase.currentStep,
  );

  const viewerId = session?.user.id ?? "";
  const withheldSet = withheldFields(session, request.typeCode);

  /*
    A draft another screen raised for a type with no ผู้รับเรื่องประจำ has
    nobody to go to, and submit answers 400 until somebody is named. Offer the
    receiving team's members — the same branch the new-request form offers.
  */
  const needsReceiver =
    request.status === "draft" &&
    request.requesterId === viewerId &&
    !request.receiverUserId;
  // 17 ธ.ค. 2569 — the same list answers who a head may transfer the work to.
  const handsOn = (request.available_actions ?? []).includes("transfer");
  // The holder's assign and the requester's choices pick from the whole company.
  const picksAnyone = (request.available_actions ?? []).some(
    (action) => action === "assign" || action === "change_receiver",
  );
  const queued =
    request.status === "submitted" &&
    !request.receiverUserId &&
    Boolean(request.receiverOrgUnitId);
  const [people, units] = await Promise.all([
    needsReceiver || handsOn || picksAnyone ? getAllDirectoryUsers() : null,
    needsReceiver || handsOn || queued || picksAnyone
      ? getOrgUnitShapes()
      : null,
  ]);
  const directory = picksAnyone
    ? {
        units: units?.ok ? units.data : [],
        people: (people?.ok ? people.data : []).map((person) => ({
          id: person.id,
          label: personPickLabel(person),
          orgUnitId: person.orgUnitId,
        })),
      }
    : null;
  /*
    The picker opens on the team the request is already with (user decision
    23 ธ.ค. 2569). One sent to a person with no team named opens on that
    person's own unit.
  */
  const holderId = holderUserIdOf(request);
  const teamNow =
    request.receiverOrgUnitId ??
    directory?.people.find((person) => person.id === holderId)?.orgUnitId;
  const pickerTeamId = directory?.units.find((unit) => unit.id === teamNow)?.id;
  const teamChoices =
    needsReceiver || handsOn
      ? (() => {
          const all = people?.ok ? people.data : [];
          const branch =
            request.receiverOrgUnitId && units?.ok
              ? subtreeIds(units.data, request.receiverOrgUnitId)
              : null;
          return all
            .filter(
              (person) =>
                !branch || (person.orgUnitId && branch.has(person.orgUnitId)),
            )
            .map((person) => ({
              id: person.id,
              label: personPickLabel(person),
            }));
        })()
      : null;
  const receiverChoices = needsReceiver ? teamChoices : null;
  const handOnChoices = handsOn ? teamChoices : null;
  // A team's request with nobody named yet: say so where the receiver would be.
  const teamQueueName = queued
    ? ((units?.ok
        ? units.data.find((unit) => unit.id === request.receiverOrgUnitId)?.name
        : null) ?? "")
    : null;

  /*
    Anyone the request already involves may comment. The read itself is what
    decided they could open it (SCOPE-03 answers 404, not 403, for anything
    else), so this only keeps somebody who reached it *as a group head* from
    joining a conversation they are not part of.
  */
  /*
    H2.2 ข้อ 3 — the receiver's form, from the snapshot taken at submit so a
    type edited mid-flight cannot change what finishing this request requires
    (REQ-01). Falls back to the live type for a request that has none yet.
  */
  const receiverSchema =
    request.typeSnapshot?.receiverFormSchema ??
    request.requestType?.receiverFormSchema ??
    null;

  /*
    REQ-04 — the bounce causes offered by the "ตีกลับ" dialog.

    Snapshot first, for the same reason and in the same order as
    `returnToRequester` on the server (`requests.service.ts`). Reading the live
    type here instead would let the picker offer a code the server then refuses
    — a failure the person on screen has no way to correct.
  */
  const returnReasons =
    request.typeSnapshot?.returnReasonCodes ??
    request.requestType?.returnReasonCodes ??
    [];

  // Handed on mid-work: nobody works on it until the new person accepts.
  const awaitsAcceptance = Boolean(request.handoverAt);

  /** Only the person carrying the request fills it in, and only while open. */
  const showReceiverForm =
    request.status === "in_progress" &&
    !awaitsAcceptance &&
    holderUserIdOf(request) === viewerId;

  // Snapshot only: the checklist is fixed at submit, and a draft has none yet.
  const checklist = request.typeSnapshot?.subRequestTypes ?? [];
  // As worded when the request was raised; older requests fall back to today's.
  const typeDescription =
    request.typeSnapshot?.description ?? request.requestType?.description;
  // The step flow pinned at submit; empty for a type that runs the fixed lifecycle.
  const flowSteps = request.flowVersion?.steps ?? [];
  const stepNames = Object.fromEntries(
    flowSteps.map((step) => [step.code, step.name]),
  );
  const currentFlowStep =
    flowSteps.find((step) => step.code === request.currentStepCode) ?? null;
  const flowMoves = request.flow_moves ?? null;
  const isFlowV2 = flowMoves?.schema_version === 2;
  // v2: the step's holder acts on it; a requester step after the first is shown here too.
  const holdsStep = isFlowV2
    ? !awaitsAcceptance && flowMoves?.holder_user_id === viewerId
    : showReceiverForm;
  const showStepCard =
    ["in_progress", "pending_approval"].includes(request.status) ||
    (isFlowV2 &&
      (request.status === "approved" ||
        (request.status === "returned" &&
          currentFlowStep?.code !== flowSteps[0]?.code)));

  const directChildren = tree.descendants.filter(
    (node) => node.parentRequestId === request.id,
  );

  const involved =
    request.requesterId === viewerId ||
    request.receiverUserId === viewerId ||
    request.assigneeUserId === viewerId ||
    (currentStep?.candidateUserIds ?? []).includes(viewerId);
  const attachments = (request.attachments ?? []).filter(
    (entry) => !entry.deletedAt,
  );

  /*
    Each side edits its own data; the other side is told until it says "seen".
    `edit_rules` comes from the same checks the save routes run.
  */
  const editRules = request.edit_rules;
  const viewerSide = viewerSideOf(request, viewerId);
  // Who may split the work, and until when, is the server's answer alone.
  const canAddChild = offeredActions(request.available_actions, session).has(
    "create_child",
  );
  // The type's list and the current step's, one entry per type; a step counts
  // only what was raised in it.
  const suggested = canAddChild
    ? [
        ...new Map(
          [
            ...unraisedSubRequests(checklist, directChildren),
            ...unraisedSubRequests(
              showStepCard ? (flowMoves?.checklist ?? []) : [],
              directChildren.filter(
                (child) => child.parentStepCode === request.currentStepCode,
              ),
            ),
          ].map((item) => [item.code, item]),
        ).values(),
      ]
    : [];
  const unread = pendingEdits(events, viewerSide);
  const unreadSummary = unread.length ? summarize(unread) : null;
  const requesterOriginals = originalValues(events, "requester");
  const receiverOriginals = originalValues(events, "receiver");
  const requesterFiles = attachments.filter((file) =>
    isRequesterFile(file, request.requesterId),
  );
  const workFiles = attachments.filter(
    (file) => !isRequesterFile(file, request.requesterId),
  );
  const requesterCanEdit =
    editRules?.requester_can_edit ??
    (["draft", "returned"].includes(request.status) &&
      request.requesterId === viewerId);
  const receiverCanEdit =
    !awaitsAcceptance && (editRules?.receiver_can_edit ?? false);
  const requesterLive =
    requesterCanEdit && REQUESTER_LIVE.includes(request.status);
  // An approver is deciding on it: they are told, and asked again when needed.
  const pendingHint =
    request.status === "pending_approval"
      ? editRules?.edit_restarts_approval
        ? messages.requestDetail.edit.pendingRestartHint
        : messages.requestDetail.edit.pendingHint
      : undefined;
  // While a step's work is checked, the card shows that step, not the check.
  const judgedStep =
    flowSteps.find((step) => step.code === editRules?.judged_step_code) ?? null;
  const cardStep = judgedStep ?? currentFlowStep;
  const requesterRemovable = requesterCanEdit
    ? requesterFiles
        .filter(
          (file) =>
            !REQUESTER_LIVE.includes(request.status) ||
            file.uploadedById === viewerId,
        )
        .map((file) => file.id)
    : [];
  const workRemovable = receiverCanEdit
    ? workFiles
        .filter((file) => file.uploadedById === viewerId)
        .map((file) => file.id)
    : [];
  const hasReceiverAnswers =
    Boolean(receiverSchema) &&
    Object.keys(request.receiverFormData ?? {}).length > 0;
  const showWorkCard =
    hasReceiverAnswers || workFiles.length > 0 || receiverCanEdit;
  const requesterLock =
    viewerSide === "requester" && !requesterCanEdit
      ? lockNote(request.status)
      : null;
  const receiverLock =
    viewerSide === "receiver" && !receiverCanEdit
      ? lockNote(request.status)
      : null;

  // Only what the header already shows: no form values, prices or comments go to the assistant.
  const chatTitle = messages.chat.context.requestTitle(
    request.requestNo ?? messages.myWork.status.draft,
  );
  const dueAt = request.slaClock?.dueAt ?? request.dueAt;
  const chatLines = [
    chatTitle,
    messages.chat.context.requestType(
      request.requestType?.name ?? request.typeCode,
    ),
    messages.chat.context.status(
      messages.myWork.status[request.status] ?? request.status,
    ),
    awaitsAcceptance && request.assignee
      ? messages.myWork.awaitingAcceptance(request.assignee.displayName)
      : null,
    currentStep
      ? messages.chat.context.currentStep(
          currentStep.stepNo,
          currentStep.approverRole,
        )
      : null,
    dueAt ? messages.chat.context.dueAt(dueAt) : null,
    request.requester
      ? messages.chat.context.requester(request.requester.displayName)
      : null,
    request.receiver
      ? messages.chat.context.receiver(request.receiver.displayName)
      : null,
    request.assignee
      ? messages.chat.context.assignee(request.assignee.displayName)
      : null,
  ];

  return (
    <RequestFailureProvider>
    <div className="space-y-4">
      <ChatRecordContext
        context={{
          id: request.id,
          type: "request",
          title: chatTitle,
          content: chatLines.filter((line) => line !== null).join("\n"),
        }}
      />
      {teamQueueName !== null && (
        <Alert
          type="info"
          showIcon
          title={messages.requestDetail.teamQueue(teamQueueName)}
          description={messages.requestDetail.teamQueueHint}
        />
      )}
      {/*
        The buttons that move the ticket. Rendered above the detail because a
        request open on this page is usually open in order to do something to
        it, not to read it.
      */}
      <RequestActions
        request={{
          ...request,
          approvalCaseId: approvalCase?.id ?? null,
          approvalStage: approvalCase?.subjectType ?? null,
          // The level may let an approval go without a note (B4).
          approveNoteOptional: currentStep?.noteRequired === "reject_or_return",
          // The plain "ทำเสร็จแล้ว" button steps aside when there is a form:
          // finishing *is* submitting it, and two controls for one action is
          // how a request gets completed with the form still blank.
          hasReceiverForm: Boolean(receiverSchema),
          returnReasons,
          flowMoves,
          stepNames,
          receiverChoices,
          handOnChoices,
          directory,
          // On a v2 step of the requester's own, nobody's work is being handed on.
          holderUserId: ["submitted", "returned", "in_progress", "on_hold"].includes(
            request.status,
          )
            ? holderUserIdOf(request)
            : null,
          pickerTeamId,
          unreadEdits: viewerSide === "receiver" ? unread.length : 0,
        }}
        session={session}
      />

      {/* CD-239 — a case's service side: in contract or billed, cause and fix */}
      {request.severity && can(session, "service.asset.read") && (
        <WorkOrderPanel
          requestId={id}
          status={request.status}
          canManage={can(session, "service.asset.manage")}
        />
      )}

      {/* การเบิก — created once an FI05 / FI06 request is approved */}
      {request.requestNo && ["FI05", "FI06"].includes(request.typeCode) && (
        <DisbursementPanel
          requestNo={request.requestNo}
          approved={["approved", "closed"].includes(request.status)}
          canCreate={can(session, "disbursement.pay")}
        />
      )}

      {discountResult?.ok && <DiscountImpactCard view={discountResult.data} />}

      {presalesStatusResult.ok &&
        presalesStatusResult.data.is_presales_request && (
          <PresalesStatusCard
            view={presalesStatusResult.data}
            canManage={can(session, "presales.solution.manage")}
          />
        )}

      {solutionResult?.ok && (
        <SolutionStartCard view={{ ...solutionResult.data, requestId: id }} />
      )}

      {packageResult?.ok && (
        <ContractRequestPackageCard
          requestId={id}
          view={packageResult.data}
          canManage={can(session, "legal.contract.manage")}
        />
      )}

      {draftResult?.ok && (
        <ContractDraftCard
          requestId={id}
          view={draftResult.data}
          canManage={can(session, "legal.contract.manage")}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Title level={4} className="mb-0!">
          {request.requestNo ?? messages.myWork.status.draft} ·{" "}
          {request.requestType?.name ?? request.typeCode}
        </Title>
        {typeDescription && (
          <TypeInfoButton
            label={messages.requestDetail.typeInfo(
              request.requestType?.name ?? request.typeCode,
            )}
            description={typeDescription}
          />
        )}
        <span className="flex flex-wrap items-center gap-2">
          <Tag color={STATUS_COLOR[request.status]}>
            {messages.myWork.status[request.status] ?? request.status}
          </Tag>
          <HandoverTag row={request} />
          {/*
            §16 หน้าที่ 4 puts `เกินกำหนด 3 ชม.` in this header. The same
            component the list column uses, so the row a reader clicked and the
            page it opened cannot report different deadlines.
          */}
          <DueBadge row={request} />
          {/* CD-67 — a case also carries its severity and response clock. */}
          <SeverityTag severity={request.severity} />
          <ResponseClock row={request} />
          {approvalCase && (
            <Text type="secondary">
              {messages.myWork.step(
                approvalCase.currentStep,
                approvalCase.steps.length,
              )}
            </Text>
          )}
        </span>
      </div>

      {unreadSummary && (
        <EditBanner
          requestId={request.id}
          title={
            viewerSide === "receiver"
              ? messages.requestDetail.edit.bannerByRequester(
                  unreadSummary.actorName,
                )
              : messages.requestDetail.edit.bannerByReceiver(
                  unreadSummary.actorName,
                )
          }
          description={[
            unreadSummary.fields
              ? messages.requestDetail.edit.bannerFields(unreadSummary.fields)
              : null,
            unreadSummary.filesAdded
              ? messages.requestDetail.edit.bannerFilesAdded(
                  unreadSummary.filesAdded,
                )
              : null,
            unreadSummary.filesRemoved
              ? messages.requestDetail.edit.bannerFilesRemoved(
                  unreadSummary.filesRemoved,
                )
              : null,
            unreadSummary.at
              ? messages.requestDetail.edit.bannerAt(when(unreadSummary.at))
              : null,
          ]
            .filter(Boolean)
            .join(", ")}
          changesAnchor={viewerSide === "receiver" ? "request-card" : "work-card"}
        />
      )}

      {flowSteps.length > 0 && (
        <RequestStepper
          steps={flowSteps}
          runs={request.stepRuns ?? []}
          currentStepCode={request.currentStepCode ?? null}
          waitingApproval={request.status === "pending_approval"}
          assigneeName={request.assignee?.displayName ?? null}
        />
      )}

      {/*
        Below `lg` both columns dissolve (`contents`) into one stack ordered by
        what the reader has to do: the step's work, the decision, then the facts.
      */}
      {/*
        The side column is sized in pixels, not as a fraction: at 0.5fr it was
        ~330px on a laptop, and the people and timeline inside wrapped every
        line two or three times — the page ran twice the height of its content.
      */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
        <div className="flex flex-col gap-2 max-lg:contents [&>*]:max-lg:order-4">
          {cardStep && flowMoves && showStepCard && (
            <div className="max-lg:order-1!">
              <CurrentStepCard
                requestId={request.id}
                stepName={cardStep.name}
                formSchema={cardStep.formSchema}
                initial={request.stepFormData?.[cardStep.code] ?? {}}
                requiresApproval={!judgedStep && flowMoves.requires_approval}
                isLast={!judgedStep && flowMoves.is_last}
                canEdit={judgedStep ? receiverCanEdit : holdsStep}
                hint={judgedStep ? pendingHint : undefined}
                requiredDocs={cardStep.requiredDocs}
                attachments={attachments}
              />
            </div>
          )}
          {/*
            Who is holding this, before what it says. "ใครรับเรื่องนี้" is the
            question a reader arrives with, and until now the screen answered
            it nowhere — the three people were fetched and used only to compare
            against the viewer's own id.
          */}

          {/*
            The two sides of the ticket, each with the data its own side edits:
            what was asked (the requester's form and documents) and what was
            done (the receiver's answers and the work's files).
          */}
          <div>
            <Card
              id="request-card"
              className="scroll-mt-4"
              title={messages.requestDetail.edit.requestCardTitle}
              size="small"
              extra={
                requesterCanEdit && request.requestType?.formSchema ? (
                  <RequestEditButton
                    requestId={request.id}
                    side="requester"
                    schema={request.requestType.formSchema}
                    values={request.formData ?? {}}
                    lockedFields={editRules?.locked_fields ?? {}}
                    updatedAt={request.updatedAt}
                    hint={
                      pendingHint ??
                      (requesterLive
                        ? messages.requestDetail.edit.requestLiveHint
                        : messages.requestDetail.edit.requestDraftHint)
                    }
                    neededBy={{
                      value: neededByOf(request),
                      required: isNeededByRequired(
                        request.requestType.formSchema,
                      ),
                      // One sent before the 28 ธ.ค. 2569 rules keeps the SLA it had.
                      setsDeadline:
                        isSlaByNeededDate(request.requestType) &&
                        (!request.requestNo || Boolean(request.slaRules)),
                      editable: !requesterLive,
                    }}
                  />
                ) : requesterLock ? (
                  <Text type="secondary" className="text-xs">
                    {requesterLock}
                  </Text>
                ) : null
              }
            >
              <div className="flex flex-col gap-4">
                <RequestFacts
                  request={request}
                  withheldSet={withheldSet}
                  originals={requesterOriginals}
                />
                <div>
                  <p className="mb-1 text-sm font-medium text-gray-500">
                    {messages.requestDetail.edit.requestFiles(
                      requesterFiles.length,
                    )}
                  </p>
                  <RequestFileList
                    requestId={request.id}
                    side="requester"
                    files={requesterFiles}
                    removableIds={requesterRemovable}
                  />
                  {/* A draft another screen raised has no form to attach its documents from. */}
                  {requesterCanEdit && (
                    <DraftAttachments
                      requestId={request.id}
                      requiredDocs={
                        (request.status === "draft"
                          ? undefined
                          : request.typeSnapshot?.requiredDocs) ??
                        request.requestType?.requiredDocs ??
                        []
                      }
                      attachedCodes={attachments
                        .map((entry) => entry.docCode)
                        .filter((code): code is string => Boolean(code))}
                      replaceable={request.status === "pending_approval"}
                    />
                  )}
                </div>
              </div>
            </Card>
          </div>
          {/*
            What the receiver recorded, once they have. The approver deciding on
            this request is deciding on *the work*, not on the ask — so a
            completed request that shows only what was requested asks them to
            approve something they cannot see.
          */}
          {showWorkCard && (
            <div>
              <Card
                id="work-card"
                className="scroll-mt-4"
                title={messages.requestDetail.edit.workCardTitle}
                size="small"
                extra={
                  receiverCanEdit &&
                  (request.status === "completed" ||
                    (request.status === "pending_approval" && !judgedStep)) &&
                  receiverSchema &&
                  !isFlowV2 ? (
                    <RequestEditButton
                      requestId={request.id}
                      side="receiver"
                      schema={receiverSchema}
                      values={request.receiverFormData ?? {}}
                      lockedFields={{}}
                      updatedAt={request.updatedAt}
                      hint={
                        pendingHint ?? messages.requestDetail.edit.workLiveHint
                      }
                    />
                  ) : receiverLock ? (
                    <Text type="secondary" className="text-xs">
                      {receiverLock}
                    </Text>
                  ) : null
                }
              >
                <div className="flex flex-col gap-4">
                  {receiverSchema && hasReceiverAnswers && (
                    <SchemaAnswers
                      schema={receiverSchema}
                      answers={request.receiverFormData ?? {}}
                      withheldSet={withheldSet}
                      originals={receiverOriginals}
                    />
                  )}
                  <div>
                    <p className="mb-1 text-sm font-medium text-gray-500">
                      {messages.requestDetail.edit.workFiles(workFiles.length)}
                    </p>
                    <RequestFileList
                      requestId={request.id}
                      side="receiver"
                      files={workFiles}
                      removableIds={workRemovable}
                    />
                    {receiverCanEdit && <WorkFileUpload requestId={request.id} />}
                  </div>
                </div>
              </Card>
            </div>
          )}
          {/*
            H2.2 ข้อ 4 — the chain this request sits in. Above the timeline
            because it is about what the request *is*, and the timeline is
            about what has happened to it.
          */}
          <div className="max-lg:order-2!">
            {receiverSchema &&
              showReceiverForm &&
              (!flowMoves || flowMoves.is_last) && (
                <ReceiverForm
                  requestId={request.id}
                  schema={receiverSchema}
                  initial={request.receiverFormData ?? {}}
                  updatedAt={request.updatedAt}
                  unreadEdits={viewerSide === "receiver" ? unread.length : 0}
                />
              )}
          </div>
          <div>
            <Card title={messages.requestDetail.treeTitle} size="small">
              <RequestTreePanel
                requestId={request.id}
                tree={tree}
                suggested={suggested}
              />
            </Card>
          </div>
          <div>
            <Card
              title={messages.requestDetail.commentsTitle(
                (request.comments ?? []).length,
              )}
              size="small"
            >
              <RequestComments
                requestId={request.id}
                comments={request.comments ?? []}
                canComment={involved && !TERMINAL.includes(request.status)}
                readOnlyNote={
                  TERMINAL.includes(request.status)
                    ? messages.requestDetail.commentClosed
                    : messages.requestDetail.commentReadOnly
                }
              />
            </Card>
          </div>
        </div>
        <div className="flex flex-col gap-2 max-lg:contents">
          <div className="max-lg:order-4">
            <Card title={messages.requestDetail.peopleTitle} size="small">
              <RequestPeople request={request} />
            </Card>
          </div>
          <div className="max-lg:order-3">
            <Card title={messages.requestDetail.chainTitle} size="small">
              {approvalCase ? (
                <>
                  <Steps
                    orientation="vertical"
                    size="small"
                    current={approvalCase.currentStep - 1}
                    items={approvalCase.steps.map((step) => ({
                      status: stepState(step.status),
                      title: `${messages.requestDetail.chainStep(step.stepNo)} · ${step.approverRole}`,
                      description: (
                        <span className="text-xs">
                          {step.approver ? nameWithEmployeeId(step.approver) : "—"}
                          {" · "}
                          {step.status === "skipped"
                            ? messages.requestDetail.stepSkipped(
                                step.skipReason,
                              )
                            : stepOutcome(step.status, approvalCase.status)}
                          {step.mode === "all" &&
                            step.status === "pending" &&
                            ` · ${messages.requestDetail.stepVotes(
                              (step.votes ?? []).filter(
                                (vote) => vote.decision === "approve",
                              ).length,
                              step.candidateUserIds.length,
                            )}`}
                          {step.decidedAt && ` · ${when(step.decidedAt)}`}
                          {/*
                            The decider's own words, beside their decision.
                            Required on approve, reject and send_back — and
                            until now readable only from the timeline in the
                            other column, so "why was this rejected" meant
                            hunting for it.
                          */}
                          {step.note && (
                            <>
                              <br />
                              <Text type="secondary">{step.note}</Text>
                            </>
                          )}
                        </span>
                      ),
                    }))}
                  />

                  {/* The two lines §16 requires under the stepper. */}
                  {/*
                    A case a v2 flow step opened has no matrix version; the
                    line printed "ตารางอำนาจเวอร์ชัน null" until it was skipped.
                  */}
                  {approvalCase.matrixVersion !== null && (
                    <Paragraph type="secondary" className="mt-3! mb-1! text-xs">
                      {approvalCase.amount
                        ? messages.requestDetail.chainFrom(
                            Number(approvalCase.amount).toLocaleString("th-TH"),
                            approvalCase.matrixVersion,
                          )
                        : messages.requestDetail.chainVersion(
                            approvalCase.matrixVersion,
                          )}
                    </Paragraph>
                  )}
                  <Paragraph type="secondary" className="mb-0! text-xs">
                    {messages.requestDetail.voidNote}
                  </Paragraph>
                </>
              ) : (
                <Text type="secondary">
                  {messages.requestForm.chainNoMatrix}
                </Text>
              )}
            </Card>
          </div>

          <div className="max-lg:order-5">
            <Card title={messages.requestDetail.timelineTitle} size="small">
              <RequestTimeline events={events} />
            </Card>
          </div>
        </div>
      </div>
      {/* Room for the action bar pinned to the bottom on phones. */}
      <div className="h-24 md:hidden" aria-hidden />
    </div>
    </RequestFailureProvider>
  );
}

/** A field whose answer is rows, not a value — drawn as a table. */
function isTableField(property: FormSchemaProperty): boolean {
  return (
    property.type === "array" &&
    Object.keys(property.items?.properties ?? {}).length > 0
  );
}

/**
 * One answer in the grid, labelled by the field that collected it.
 *
 * A field the caller may not see is *absent* from the payload — the backend
 * strips it (SCOPE-04) — so a name the schema declares but the data does not
 * carry prints as `••••••` rather than as empty. That is the `margin` case in
 * the mockup, and it means the mask cannot be lifted by reading the page
 * source.
 *
 * A table field takes the **whole row** and folds into a `Collapse` whose
 * header is the field's own name. Squeezed into one of three columns, a table
 * of five columns was legible only by scrolling it sideways — and the label
 * above it repeated what the header now says.
 */
function AnswerField({
  name,
  property,
  answers,
  withheldSet,
  original,
}: {
  readonly name: string;
  readonly property: FormSchemaProperty;
  readonly answers: Record<string, unknown>;
  /** From `withheldFields`; null falls back to "absent = withheld". */
  readonly withheldSet: ReadonlySet<string> | null;
  /** Set when this answer changed after submit: its first change, old value included. */
  readonly original?: FieldChange;
}) {
  const withheld =
    !(name in answers) && (withheldSet ? withheldSet.has(name) : true);
  const label = property.title ?? name;
  const value = answers[name];

  if (!withheld && isTableField(property)) {
    const rows = Array.isArray(value) ? value.length : 0;

    return (
      <div className={FIELD_SPAN.full}>
        <Collapse
          ghost
          size="small"
          /* Open on arrival: this page exists to be read, and an approver
             deciding on a folded table is deciding on what they cannot see. */
          defaultActiveKey={[name]}
          items={[
            {
              key: name,
              label: (
                <span className="text-sm font-medium text-gray-500">
                  {label}
                  {rows > 0 && ` · ${messages.requestDetail.tableRows(rows)}`}
                  {original && <EditedTag original={original} />}
                </span>
              ),
              children: <FormAnswer property={property} value={value} />,
            },
          ]}
        />
      </div>
    );
  }

  return (
    <div className={FIELD_SPAN[fieldWidthOf(property, "third")]}>
      <p className="text-sm font-medium text-gray-500">
        {label}
        {original && <EditedTag original={original} />}
      </p>
      {withheld ? (
        <Text type="secondary">{messages.requestDetail.masked}</Text>
      ) : (
        <div
          className={
            isMultilineField(property) ? "whitespace-pre-wrap" : undefined
          }
        >
          <FormAnswer property={property} value={value} />
        </div>
      )}
    </div>
  );
}

/** Nothing typed: no value, blank text, or a table with no rows. */
function isBlankAnswer(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "") ||
    (Array.isArray(value) && value.length === 0)
  );
}

/**
 * A form's answers in the order the form asked for them, for a `FIELD_GRID`.
 *
 * Fields left blank fold into one line at the end naming them — seventeen
 * fields of which eleven read "—" hid the six that mattered. A withheld field
 * is not blank (it prints masked), and neither is one edited to blank: its
 * "edited" tag is the only trace of what was there.
 */
function AnswerFields({
  properties,
  answers,
  withheldSet,
  originals,
}: {
  readonly properties: Record<string, FormSchemaProperty>;
  readonly answers: Record<string, unknown>;
  readonly withheldSet: ReadonlySet<string> | null;
  readonly originals?: ReadonlyMap<string, FieldChange>;
}) {
  const entries = Object.entries(properties).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );
  // Absent from the payload means withheld, unless the backend listed what it
  // withheld and this field is not on the list.
  const withheld = (name: string) =>
    !(name in answers) && (withheldSet ? withheldSet.has(name) : true);
  const unanswered = (name: string) =>
    !withheld(name) && !originals?.has(name) && isBlankAnswer(answers[name]);

  const filled = entries.filter(([name]) => !unanswered(name));
  const empty = entries.filter(([name]) => unanswered(name));
  const field = ([name, property]: [string, FormSchemaProperty]) => (
    <AnswerField
      key={name}
      name={name}
      property={property}
      answers={answers}
      withheldSet={withheldSet}
      original={originals?.get(name)}
    />
  );

  return (
    <>
      {filled.map(field)}
      {empty.length > 0 && (
        <details className={`${FIELD_SPAN.full} text-sm`}>
          <summary className="cursor-pointer py-1 text-[var(--app-text-muted)]">
            <span className="font-medium">
              {messages.requestDetail.notFilled(empty.length)}
            </span>{" "}
            {empty.map(([name, property]) => property.title ?? name).join(", ")}
          </summary>
          <div className={`${FIELD_GRID} pt-3`}>{empty.map(field)}</div>
        </details>
      )}
    </>
  );
}

/** "แก้ไขแล้ว" beside a label; the tooltip names the value it replaced. */
function EditedTag({ original }: { readonly original: FieldChange }) {
  const m = messages.requestDetail.edit;
  return (
    <Tooltip
      title={
        original.sensitive
          ? m.editedSensitive
          : m.editedBefore(valueText(original.before))
      }
    >
      <Tag className="ml-2! align-middle" bordered={false}>
        {m.editedTag}
      </Tag>
    </Tooltip>
  );
}

/**
 * A schema's answers, as a labelled list.
 *
 * Shares `AnswerField` with the request's own facts: this used to print its
 * values with `String(...)`, which turned a table field into
 * `[object Object],[object Object]` — the very defect `FormAnswer` was written
 * to fix, fixed in only one of the two places that needed it.
 */
function SchemaAnswers({
  schema,
  answers,
  withheldSet,
  originals,
}: {
  schema: FormSchema;
  answers: Record<string, unknown>;
  withheldSet: ReadonlySet<string> | null;
  originals?: ReadonlyMap<string, FieldChange>;
}) {
  return (
    <div className={FIELD_GRID}>
      <AnswerFields
        properties={schema.properties ?? {}}
        answers={answers}
        withheldSet={withheldSet}
        originals={originals}
      />
    </div>
  );
}

/**
 * One answer, printed the way its field was filled in.
 *
 * A table field holds rows of objects, and `String(value)` turned those into
 * `[object Object],[object Object]` — the answers were stored correctly and
 * unreadable on the one screen that exists to read them.
 */
function FormAnswer({
  property,
  value,
}: {
  readonly property: FormSchemaProperty;
  readonly value: unknown;
}) {
  const columns = Object.entries(property.items?.properties ?? {}).sort(
    ([, a], [, b]) => fieldOrder(a) - fieldOrder(b),
  );

  if (property.type !== "array" || !columns.length || !Array.isArray(value)) {
    return <>{answerText(property, value)}</>;
  }

  const rows = value.filter(
    (row): row is Record<string, unknown> =>
      typeof row === "object" && row !== null && !Array.isArray(row),
  );

  if (!rows.length) return <Text type="secondary">—</Text>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[24rem] text-sm">
        <thead>
          <tr className="border-b border-black/10 text-left">
            {columns.map(([column, spec]) => (
              <th key={column} className="px-2 py-1 font-medium">
                {spec.title ?? column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-b border-black/5">
              {columns.map(([column, spec]) => (
                <td key={column} className="px-2 py-1">
                  {/* A column the reader may not see was deleted by the
                      masking interceptor, so it is absent, not blank. */}
                  {column in row ? (
                    answerText(spec, row[column])
                  ) : (
                    <Text type="secondary">
                      {messages.requestDetail.masked}
                    </Text>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RequestFacts({
  request,
  withheldSet,
  originals,
}: {
  request: RequestDetail;
  withheldSet: ReadonlySet<string> | null;
  originals?: ReadonlyMap<string, FieldChange>;
}) {
  const properties = withoutNeededBy(
    request.requestType?.formSchema?.properties ?? {},
  );
  const formData = request.formData ?? {};
  const neededBy = neededByOf(request);
  // Edits made while the date was still an answer in the type's form.
  const neededByOriginal =
    originals?.get("needed_by_date") ?? originals?.get("needed_by");

  return (
    <div className={FIELD_GRID}>
      <div className={FIELD_SPAN.third}>
        <p className="text-sm font-medium text-gray-500">
          {messages.requestDetail.submittedAt}
        </p>
        <p className="text-sm">
          {request.submittedAt ? when(request.submittedAt) : "—"}
        </p>
      </div>
      <div className={FIELD_SPAN.third}>
        <p className="text-sm font-medium text-gray-500">
          {messages.requestDetail.createdAt}
        </p>
        <p className="text-sm">
          {request.createdAt ? when(request.createdAt) : "—"}
        </p>
      </div>
      <div className={FIELD_SPAN.third}>
        <p className="text-sm font-medium text-gray-500">
          {messages.requestDetail.reference}
        </p>
        <p className="text-sm">
          {request.refId ? `${request.refType ?? "ref"} ${request.refId}` : "—"}
        </p>
      </div>
      <div className={FIELD_SPAN.third}>
        <p className="text-sm font-medium text-gray-500">
          {messages.requestForm.neededBy}
          {neededByOriginal && <EditedTag original={neededByOriginal} />}
        </p>
        <p className="text-sm">{neededBy ? dayText(neededBy) : "—"}</p>
      </div>
      {request.status === "on_hold" && request.holdUntil && (
        <div className={FIELD_SPAN.third}>
          <p className="text-sm font-medium text-gray-500">
            {messages.requestDetail.followUpDate}
          </p>
          <p className="text-sm">{dayText(request.holdUntil)}</p>
        </div>
      )}
      {/*
        Only on a cancelled request, because REQ-05 requires the reason and
        nothing else on this page carried it — a cancelled request explained
        itself only if the reason happened to land in a timeline entry.
      */}
      {request.status === "cancelled" && (
        <div className={FIELD_SPAN.third}>
          <p className="text-sm font-medium text-gray-500">
            {messages.requestDetail.cancelReasonLabel}
          </p>
          <p className="text-sm">{request.cancelReason || "—"}</p>
        </div>
      )}
      <AnswerFields
        properties={properties}
        answers={formData}
        withheldSet={withheldSet}
        originals={originals}
      />
    </div>
  );
}

/**
 * The three people a request passes through, and how to reach them.
 *
 * A row is omitted rather than dashed when the person does not exist yet: a
 * request nobody has been assigned has no assignee, which is a normal state and
 * not a missing value. Dashes here would read as "we lost it".
 *
 * `orgUnit` is the person's current team, not the request's own
 * `receiverOrgUnitId` — that column is a snapshot of where the work sat when it
 * was raised, which answers a reporting question rather than "who do I call".
 */
function RequestPeople({ request }: { request: RequestDetail }) {
  const people: { label: string; person: RequestPerson | null | undefined }[] =
    [
      { label: messages.requestDetail.requester, person: request.requester },
      { label: messages.requestDetail.receiverLabel, person: request.receiver },
      { label: messages.requestDetail.assigneeLabel, person: request.assignee },
    ];

  // Every role keeps its own row, even when one person holds two: this card
  // is a record of who held which part of the request (21 Dec 2026).
  const known = people.filter(
    (entry): entry is { label: string; person: RequestPerson } =>
      Boolean(entry.person),
  );

  if (!known.length) return <Text type="secondary">—</Text>;

  // Role and name only; the rest is a click away, on the name (21 Dec 2026).
  return (
    <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
      {known.map(({ label, person }) => (
        <Fragment key={label}>
          <dt className="whitespace-nowrap text-gray-500">{label}</dt>
          <dd className="m-0 min-w-0">
            <PersonName person={person} />
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}
