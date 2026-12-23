"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  App,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Space,
  Steps,
  Tag,
  Timeline,
} from "antd";
import Text from "antd/es/typography/Text";
import dayjs from "dayjs";
import { appApi } from "@/lib/api/client";
import type { PresalesRequestStatus } from "@/lib/api/presales";
import { messages } from "@/lib/messages";

const m = messages.presales.status;

/** The gates in the order a request passes them; the six work phases share one. */
const GATES = [
  "DRAFT",
  "SUBMITTED",
  "ASSIGNED",
  "IN_PROGRESS",
  "TECHNICAL_REVIEW",
  "APPROVAL",
  "COMPLETED",
] as const;

const PHASES = [
  "ANALYSIS",
  "WAITING_INFO",
  "SURVEY",
  "DESIGNING",
  "PRODUCT_MAPPING",
  "BOM_DRAFT",
];

export const PRESALES_STATUS_COLOR: Record<string, string> = {
  DRAFT: "default",
  SUBMITTED: "gold",
  ASSIGNED: "gold",
  ANALYSIS: "blue",
  WAITING_INFO: "orange",
  SURVEY: "blue",
  DESIGNING: "blue",
  PRODUCT_MAPPING: "blue",
  BOM_DRAFT: "blue",
  TECHNICAL_REVIEW: "purple",
  APPROVAL: "purple",
  REVISION: "orange",
  COMPLETED: "green",
  CANCELLED: "default",
};

/** Which gate a status sits at, for the stepper. */
function gateIndexOf(status: string): number {
  if (PHASES.includes(status)) return GATES.indexOf("IN_PROGRESS");
  // Sent back: the work is with the engineer (or Sales) again.
  if (status === "REVISION") return GATES.indexOf("IN_PROGRESS");
  const index = GATES.indexOf(status as (typeof GATES)[number]);
  return index < 0 ? 0 : index;
}

/**
 * CD-298 — where a Pre-Sales request stands, in the spec's fourteen names.
 * The gates are decided in OSD Workflow and only shown here; the engineer
 * moves the work phase.
 */
export function PresalesStatusCard({
  view,
  canManage,
}: {
  readonly view: PresalesRequestStatus;
  /** `presales.solution.manage` — may move the work phase. */
  readonly canManage: boolean;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [phase, setPhase] = useState<string | undefined>(
    view.work_phase ?? undefined,
  );
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!phase) return;
    setBusy(true);
    const result = await appApi(`presales/requests/${view.request_id}/phase`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phase,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    });
    setBusy(false);
    if (!result.ok) {
      void message.error(result.message);
      return;
    }
    void message.success(m.saved);
    setNote("");
    router.refresh();
  }

  /** The button whose reason box is open. */
  const [asking, setAsking] = useState<{
    action: string;
    noteRequired: boolean;
  } | null>(null);
  const [reason, setReason] = useState("");

  async function press(action: string, why: string) {
    setBusy(true);
    const result = await appApi(
      `presales/requests/${view.request_id}/actions`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(why.trim() ? { note: why.trim() } : {}),
        }),
      },
    );
    setBusy(false);
    if (!result.ok) {
      void message.error(result.message);
      return;
    }
    void message.success(m.sent);
    setAsking(null);
    setReason("");
    router.refresh();
  }

  const cancelled = view.status === "CANCELLED";
  const RETURNS = ["REVIEW_RETURN", "APPROVE_RETURN", "REQUEST_REVISION"];

  return (
    <Card
      size="small"
      title={m.title}
      extra={
        <Tag color={PRESALES_STATUS_COLOR[view.status]}>
          {m.names[view.status] ?? view.status}
        </Tag>
      }
    >
      {!cancelled && (
        <Steps
          size="small"
          current={gateIndexOf(view.status)}
          status={view.status === "REVISION" ? "error" : undefined}
          items={GATES.map((gate) => ({
            title: m.gates[gate],
            description:
              gate === "IN_PROGRESS" && gateIndexOf(view.status) === 3
                ? m.names[view.status]
                : undefined,
          }))}
        />
      )}
      <Text type="secondary" className="mt-3 block text-xs">
        {m.hint}
      </Text>

      {view.gate === "APPROVED" && view.status === "APPROVAL" && (
        <Alert className="mt-3" type="success" showIcon title={m.approved} />
      )}

      {view.pending_action ? (
        <Alert
          className="mt-3"
          type="info"
          showIcon
          title={m.pending(
            m.actions[view.pending_action] ?? view.pending_action,
          )}
        />
      ) : (
        view.actions.length > 0 && (
          <Space wrap className="mt-3">
            {view.actions.map(({ action, note_required }) => (
              <Button
                key={action}
                type={RETURNS.includes(action) ? "default" : "primary"}
                danger={RETURNS.includes(action)}
                loading={busy}
                onClick={() =>
                  note_required
                    ? setAsking({ action, noteRequired: true })
                    : void press(action, "")
                }
              >
                {m.actions[action] ?? action}
              </Button>
            ))}
          </Space>
        )
      )}

      <Modal
        open={asking !== null}
        title={asking ? (m.actions[asking.action] ?? asking.action) : ""}
        okText={m.confirm}
        cancelText={m.cancel}
        confirmLoading={busy}
        okButtonProps={{ disabled: !reason.trim() }}
        onCancel={() => setAsking(null)}
        onOk={() => asking && void press(asking.action, reason)}
      >
        <Input.TextArea
          rows={4}
          maxLength={2000}
          placeholder={m.reason}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>

      {canManage && view.can_set_phase && !view.pending_action && (
        <Space wrap className="mt-3">
          <Select
            style={{ width: 240 }}
            placeholder={m.pickPhase}
            value={phase}
            onChange={setPhase}
            options={PHASES.map((code) => ({
              value: code,
              label: m.names[code],
            }))}
          />
          <Input
            style={{ width: 280 }}
            placeholder={m.note}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button
            type="primary"
            loading={busy}
            disabled={!phase || phase === view.work_phase}
            onClick={() => void save()}
          >
            {m.savePhase}
          </Button>
        </Space>
      )}

      {view.history.length > 0 && (
        <Timeline
          className="mt-4"
          items={view.history.map((event) => ({
            key: event.id,
            children: (
              <span>
                {event.kind === "action"
                  ? m.asked(m.actions[event.toValue] ?? event.toValue)
                  : m.moved(
                      m.names[event.fromValue ?? ""] ?? event.fromValue,
                      m.names[event.toValue] ?? event.toValue,
                    )}
                <Text type="secondary" className="ml-2 text-xs">
                  {dayjs(event.createdAt).format("DD/MM/YY HH:mm")}
                  {" · "}
                  {event.source === "workflow"
                    ? m.byWorkflow(event.actorLabel)
                    : event.kind === "action"
                      ? (event.actorLabel ?? "")
                      : m.byUser}
                </Text>
                {event.note && (
                  <Text type="secondary" className="block text-xs">
                    {event.note}
                  </Text>
                )}
              </span>
            ),
          }))}
        />
      )}
    </Card>
  );
}
