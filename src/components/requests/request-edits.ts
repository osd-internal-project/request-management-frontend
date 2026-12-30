import type {
  EditSide,
  FieldChange,
  RequestEditData,
  RequestEventRow,
} from "@/lib/api/types";
import { messages } from "@/lib/messages";

/**
 * When an edit from the other side is news to the viewer: the requester's edits
 * once the request was sent, the receiver's once the work was reported done.
 */
const WATCHED_STATUSES: Record<EditSide, readonly string[]> = {
  requester: ["submitted", "in_progress", "on_hold"],
  receiver: ["completed"],
};

/** Whether an answer carries the "แก้ไขแล้ว" tag: an approver looks for it too (29 ธ.ค. 2569). */
const isTagged = (edit: RequestEditData) =>
  edit.status === "pending_approval" ||
  WATCHED_STATUSES[edit.side].includes(edit.status);

export interface EditedEvent {
  readonly event: RequestEventRow;
  readonly edit: RequestEditData;
}

/** `request.edited` data read defensively: the timeline must not break on an odd row. */
export function editDataOf(event: RequestEventRow): RequestEditData | null {
  if (event.type !== "request.edited") return null;
  const data = event.data ?? {};
  if (data.side !== "requester" && data.side !== "receiver") return null;
  const strings = (value: unknown) =>
    Array.isArray(value)
      ? value.filter((entry): entry is string => typeof entry === "string")
      : [];
  return {
    side: data.side,
    status: typeof data.status === "string" ? data.status : "",
    fields: Array.isArray(data.fields)
      ? data.fields.filter(
          (entry): entry is FieldChange =>
            typeof entry === "object" &&
            entry !== null &&
            typeof (entry as { field?: unknown }).field === "string",
        )
      : [],
    files_added: strings(data.files_added),
    files_removed: strings(data.files_removed),
    approval_restarted: data.approval_restarted === true,
  };
}

/**
 * The one person responsible for the work — `holderUserIdOf` on the backend.
 * A receiver who handed it on is history, not a second holder.
 */
export function holderUserIdOf(request: {
  receiverUserId?: string | null;
  assigneeUserId?: string | null;
}): string | null {
  return request.assigneeUserId ?? request.receiverUserId ?? null;
}

/** Which side the viewer edits from, or null for someone who is neither. */
export function viewerSideOf(
  request: {
    requesterId?: string;
    receiverUserId?: string | null;
    assigneeUserId?: string | null;
  },
  viewerId: string,
): EditSide | null {
  if (!viewerId) return null;
  if (request.requesterId === viewerId) return "requester";
  if (holderUserIdOf(request) === viewerId) return "receiver";
  return null;
}

/** The other side's edits since the viewer's side last acknowledged, oldest first. */
export function pendingEdits(
  events: readonly RequestEventRow[],
  viewerSide: EditSide | null,
): EditedEvent[] {
  if (!viewerSide) return [];
  const other: EditSide = viewerSide === "requester" ? "receiver" : "requester";
  const lastAck = Math.max(
    0,
    ...events
      .filter(
        (event) =>
          event.type === "request.edit_acknowledged" &&
          event.data?.side === viewerSide,
      )
      .map((event) => event.seq),
  );

  return events.flatMap((event) => {
    const edit = editDataOf(event);
    return edit &&
      event.seq > lastAck &&
      edit.side === other &&
      WATCHED_STATUSES[other].includes(edit.status)
      ? [{ event, edit }]
      : [];
  });
}

/** What the banner counts: distinct fields, files in, files out, and the latest edit. */
export function summarize(edits: readonly EditedEvent[]) {
  const fields = new Set(
    edits.flatMap(({ edit }) => (edit.fields ?? []).map((f) => f.field)),
  );
  const latest = edits.at(-1)?.event ?? null;
  return {
    fields: fields.size,
    filesAdded: edits.reduce((n, { edit }) => n + (edit.files_added?.length ?? 0), 0),
    filesRemoved: edits.reduce((n, { edit }) => n + (edit.files_removed?.length ?? 0), 0),
    actorName: latest?.actor?.displayName ?? messages.requestDetail.system,
    at: latest?.createdAt ?? null,
  };
}

/**
 * Each field of one side changed after submit, with the value it had before its
 * first change — what the "แก้ไขแล้ว" tag shows.
 */
export function originalValues(
  events: readonly RequestEventRow[],
  side: EditSide,
): Map<string, FieldChange> {
  const firsts = new Map<string, FieldChange>();
  for (const event of events) {
    const edit = editDataOf(event);
    if (!edit || edit.side !== side || !isTagged(edit)) continue;
    for (const change of edit.fields ?? []) {
      if (!firsts.has(change.field)) firsts.set(change.field, change);
    }
  }
  return firsts;
}

/** A stored answer as one short line, for a diff or a tooltip. */
export function valueText(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value)) return messages.requestDetail.edit.rows(value.length);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
