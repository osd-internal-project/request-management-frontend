"use client";

import type { ReactNode } from "react";
import { Empty, Typography } from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import type { RequestEditData, RequestEventRow } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { nameWithEmployeeId } from "@/lib/person-label";
import { dayText } from "@/components/requests/needed-by";
import { editDataOf, valueText } from "@/components/requests/request-edits";

/** Thai date + time as §16 prints it: `23 ส.ค. 16:40 น.` */
function when(iso: string): string {
  const at = new Date(iso);

  return `${at.toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
  })} ${at.toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
  })} น.`;
}

/**
 * The reason attached to a transition.
 *
 * Every backward move already stored one — a return reason, a hold reason, a
 * cancel reason, an approver's remark — in `RequestEvent.data`, and the
 * timeline read `type`, actor and status and stopped there. So the system knew
 * why a request had bounced and the screen would not say.
 */
function reasonOf(event: RequestEventRow): string | null {
  const data = event.data ?? {};
  const value = data.note ?? data.reason;
  if (typeof value !== "string" || !value.trim()) return null;

  // A code the backend wrote, not words a person typed.
  return messages.requestDetail.eventReasons[value] ?? value;
}

type Tone = "green" | "red" | "gold" | "blue";

/** Which way an event leans, from its type string. */
function toneOf(type: string): Tone {
  if (
    type.includes("reject") ||
    type.includes("return") ||
    type.includes("reopened") ||
    type.includes("cancel") ||
    type.includes("held") ||
    type.includes("DECLINED") ||
    type.includes("deny")
  ) {
    return "red";
  }
  if (
    type.includes("approve") ||
    type.includes("completed") ||
    type.includes("closed") ||
    type.includes("accepted") ||
    type.includes("ACCEPTED")
  ) {
    return "green";
  }
  if (type.includes("review") || type.includes("routed")) return "gold";

  return "blue";
}

const DOT_STYLE: Record<Tone, string> = {
  green: "bg-green-50 text-green-600",
  red: "bg-red-50 text-red-500",
  gold: "bg-amber-50 text-amber-500",
  blue: "bg-sky-50 text-sky-500",
};

const DOT_ICON: Record<Tone, ReactNode> = {
  green: <CheckCircleOutlined />,
  red: <CloseCircleOutlined />,
  gold: <ClockCircleOutlined />,
  blue: <SyncOutlined />,
};

/**
 * REQ-07 — what happened to this request, in order.
 *
 * Comments live next door in [[RequestComments]] now: an event is something
 * the system recorded, not something a person said, and the two read as
 * different kinds of fact once they are not interleaved in one list.
 *
 * Hand-rolled rather than antd's `Timeline`: that component sizes its own
 * dot and rail from a fixed 8px marker, so a custom icon dot (needed to tell
 * an approval from a bounce at a glance) threw the rail off-centre no matter
 * how the item's CSS variables were overridden. A three-column row — label,
 * dot-and-rail, card — gives the same picture with alignment that doesn't
 * fight the library.
 */
export function RequestTimeline({
  events,
}: {
  readonly events: RequestEventRow[];
}) {
  if (!events.length) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={messages.requestDetail.timelineEmpty}
      />
    );
  }

  return (
    <ol className="m-0 list-none p-0">
      {events.map((event, index) => {
        const actor =
          event.actorLabel === "system"
            ? messages.requestDetail.system
            : event.actor
              ? nameWithEmployeeId(event.actor)
              : messages.requestDetail.system;
        const edit = editDataOf(event);
        const label = edit
          ? editTitle(edit)
          : (messages.requestDetail.events[event.type] ?? event.type);
        // A v2 step event carries the step's name; without it every move read the same.
        const stepName =
          typeof event.data?.name === "string" ? event.data.name : null;
        const title =
          stepName && event.type.startsWith("request.step")
            ? messages.requestDetail.eventWithStep(label, stepName)
            : event.moved && (event.moved.to || event.moved.from)
              ? messages.requestDetail.eventMoved(
                  label,
                  event.moved.from?.displayName ?? null,
                  event.moved.to?.displayName ??
                    messages.requestDetail.eventTeamQueue,
                )
              : label;
        const fromStatus =
          event.fromStatus &&
          (messages.myWork.status[event.fromStatus] ?? event.fromStatus);
        const toStatus =
          event.toStatus &&
          (messages.myWork.status[event.toStatus] ?? event.toStatus);
        const tone = toneOf(event.type);
        const reason = reasonOf(event);
        const followUp =
          typeof event.data?.follow_up_date === "string"
            ? event.data.follow_up_date
            : null;
        const isLast = index === events.length - 1;

        return (
          /*
            What happened and when, who did it, and the status move — the
            `ร่าง → รอรับ` line stays: it is the log of who moved the request
            where (21 Dec 2026). The time used to be a column of its own and each event
            a bordered card, which left the text ~150px in the side column and
            wrapped one event over five lines.
          */
          <li key={event.id} className={`flex gap-2 ${isLast ? "" : "pb-2"}`}>
            <div className="flex flex-col items-center">
              <span
                className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] ring-2 ring-white ${DOT_STYLE[tone]}`}
              >
                {DOT_ICON[tone]}
              </span>
              {!isLast && (
                <span className="-mb-2 mt-0.5 w-px flex-1 bg-slate-200" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <Typography.Text strong className="text-xs text-gray-800">
                  {title}
                </Typography.Text>
                <span className="shrink-0 text-xs whitespace-nowrap text-gray-500">
                  {when(event.createdAt)}
                </span>
              </div>

              {/*
                Who, then the status move on the same line. The move is one
                nowrap unit: when it does not fit it drops whole to the next
                line instead of breaking inside a Thai word.
              */}
              <div className="text-xs leading-[18px] text-gray-500">
                {actor}
                {(fromStatus || toStatus) && (
                  <>
                    {" "}
                    <span className="whitespace-nowrap">
                      ·{" "}
                      {fromStatus && toStatus
                        ? `${fromStatus} → ${toStatus}`
                        : (fromStatus ?? toStatus)}
                    </span>
                  </>
                )}
              </div>

              {event.moved?.team && (
                <div className="text-xs leading-[18px] text-gray-500">
                  {messages.requestDetail.eventTeamMoved(
                    event.moved.team.from,
                    event.moved.team.to,
                  )}
                </div>
              )}

              {followUp && (
                <div className="text-xs leading-[18px] text-gray-500">
                  {messages.requestDetail.followUpDate} {dayText(followUp)}
                </div>
              )}

              {edit?.approval_restarted && (
                <div className="text-xs leading-[18px] text-gray-500">
                  {messages.requestDetail.edit.approvalRestarted}
                </div>
              )}

              {edit && <EditDiff edit={edit} />}

              {reason && (
                <div className="mt-1 rounded border-l-2 border-slate-300 bg-slate-50 px-2 py-0.5 text-xs leading-[18px] break-words whitespace-pre-wrap text-gray-700">
                  {reason}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function editCount(edit: RequestEditData): number {
  return (
    (edit.fields?.length ?? 0) +
    (edit.files_added?.length ?? 0) +
    (edit.files_removed?.length ?? 0)
  );
}

function editTitle(edit: RequestEditData): string {
  const m = messages.requestDetail.edit;
  return edit.side === "requester"
    ? m.timelineRequester(editCount(edit))
    : m.timelineReceiver(editCount(edit));
}

/**
 * What one edit changed, folded: the old value struck through in muted grey above
 * the new one. No red or green — red on this screen means "not approved".
 */
function EditDiff({ edit }: { readonly edit: RequestEditData }) {
  const m = messages.requestDetail.edit;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-xs text-[var(--app-text-muted)]">
        {m.viewChanges}
      </summary>
      <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0">
        {(edit.fields ?? []).map((change) => (
          <li key={change.field}>
            <div className="text-xs font-medium text-gray-600">
              {m.settings[change.field] ?? change.title}
            </div>
            {change.sensitive ? (
              <div className="text-xs text-[var(--app-text-muted)]">
                {m.sensitiveValue}
              </div>
            ) : (
              <>
                <div className="break-words text-[var(--app-text-muted)] line-through">
                  {valueText(change.before)}
                </div>
                <div className="break-words text-gray-800">
                  {valueText(change.after)}
                </div>
              </>
            )}
          </li>
        ))}
        {(edit.files_added ?? []).map((name) => (
          <li key={`+${name}`} className="text-gray-800">
            {m.fileAdded(name)}
          </li>
        ))}
        {(edit.files_removed ?? []).map((name) => (
          <li key={`-${name}`} className="text-[var(--app-text-muted)] line-through">
            {m.fileRemoved(name)}
          </li>
        ))}
      </ul>
    </details>
  );
}
