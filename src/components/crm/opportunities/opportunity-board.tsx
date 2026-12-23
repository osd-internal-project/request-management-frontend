"use client";

import { useState } from "react";
import Link from "next/link";
import { App, Button, Card, Dropdown, Progress, Space, Tag } from "antd";
import { MoreOutlined } from "@ant-design/icons";
import Text from "antd/es/typography/Text";
import dayjs from "dayjs";
import {
  isOpportunityOpen,
  opportunityStageView,
  useOpportunityStages,
} from "@/components/crm/opportunities/opportunity-stages";
import {
  FollowUpTags,
  formatAmount,
  OpportunityParty,
} from "@/components/crm/opportunities/opportunity-list";
import { appApi } from "@/lib/api/client";
import type { OpportunityStageSummary } from "@/lib/api/sales";
import type { SalesTargetRow } from "@/lib/api/sales-targets";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import type { OpportunityRow } from "@/lib/api/types";

const m = messages.sales.opportunities;
const mb = m.board;

/** คอลัมน์ก่อนรายการขั้นของบริษัทจะโหลดเสร็จ — ชุดระบบเดิม. */
const FALLBACK_COLUMNS: string[] = [
  "qualifying",
  "proposing",
  "negotiating",
  "won",
  "lost",
];

/**
 * มุมมองการ์ดของทะเบียนโอกาสการขาย — หนึ่งคอลัมน์ต่อหนึ่งขั้น ลากการ์ดข้าม
 * คอลัมน์เพื่อเลื่อนขั้นได้ (แบบเดียวกับ `lead-board.tsx`).
 *
 * ขั้นระหว่างทางยิง `PATCH /opportunities/:id` ตรง ๆ. ปลายทางสองช่องต้องการ
 * ข้อมูลเพิ่ม จึงส่งต่อให้ทางเดิม: "ชนะ" = เปิดใบสั่งขาย (สร้างทะเบียนลูกค้า,
 * PO 10 ก.ย. 2569) ซึ่งทำในหน้ารายละเอียด และ "แพ้" ต้องมีเหตุผลมาตรฐาน.
 */
export function OpportunityBoard({
  rows,
  total,
  canManage,
  onWin,
  onLose,
  onMoved,
  stageSummary,
  targets = [],
}: {
  rows: OpportunityRow[];
  total: number;
  canManage: boolean;
  /** CD-74 — ยอดของทุกแถวที่ตรงตัวกรอง; ไม่มี = รวมจากการ์ดที่โหลด. */
  stageSummary?: OpportunityStageSummary[];
  /** CD-74 — เป้าเดือนนี้ที่ใช้เทียบ. */
  targets?: SalesTargetRow[];
  onWin: (opportunity: OpportunityRow) => void;
  onLose: (opportunity: OpportunityRow) => void;
  onMoved: () => void;
}) {
  const { message } = App.useApp();
  const [dragging, setDragging] = useState<OpportunityRow | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const stages = useOpportunityStages();

  // คอลัมน์ตามลำดับที่บริษัทตั้ง — ขั้นที่ปิดใช้งานยังแสดงถ้ามีการ์ดค้างอยู่ และ
  // รหัสที่ไม่อยู่ในรายการแล้วต่อท้าย เพื่อไม่ให้การ์ดหายจากกระดาน
  const held = (code: string) =>
    rows.some((row) => row.stage === code) ||
    (stageSummary?.find((entry) => entry.stage === code)?.count ?? 0) > 0;
  const listed =
    stages.length > 0
      ? stages
          .filter((stage) => stage.active || held(stage.code))
          .map((stage) => stage.code)
      : FALLBACK_COLUMNS;
  const columns = [
    ...listed,
    ...[...new Set(rows.map((row) => row.stage))].filter(
      (code) => !listed.includes(code),
    ),
  ];
  // วางการ์ดลงขั้นที่ปิดใช้งานไม่ได้ — backend ปฏิเสธอยู่แล้ว
  const droppable = (code: string) =>
    stages.find((stage) => stage.code === code)?.active !== false;

  const draggable = (row: OpportunityRow) =>
    canManage && isOpportunityOpen(row.stage);

  function accepts(stage: string): boolean {
    return (
      dragging !== null &&
      draggable(dragging) &&
      dragging.stage !== stage &&
      droppable(stage)
    );
  }

  async function move(row: OpportunityRow, stage: string) {
    setBusyId(row.id);
    const result = await appApi(`opportunities/${row.id}`, {
      method: "PATCH",
      body: JSON.stringify({ stage }),
    });
    setBusyId(null);

    if (!result.ok) {
      message.error(result.message);
      return;
    }

    message.success(mb.moved);
    onMoved();
  }

  function drop(stage: string) {
    const row = dragging;
    setDragging(null);
    setHovered(null);
    if (!row || !accepts(stage)) return;

    if (stage === "won") onWin(row);
    else if (stage === "lost") onLose(row);
    else void move(row, stage);
  }

  return (
    <div className="space-y-2">
      {targets.length > 0 && <PipelineTargets targets={targets} />}
      {canManage && (
        <Text type="secondary" className="text-xs">
          {mb.dragHint}
        </Text>
      )}

      <div className="flex gap-3 overflow-x-auto pb-2">
        {columns.map((stage) => {
          const view = opportunityStageView(stages, stage);
          const cards = rows.filter((row) => row.stage === stage);
          const active = accepts(stage);
          const server = stageSummary?.find((entry) => entry.stage === stage);
          const count = server?.count ?? cards.length;
          const sum =
            server?.amount ??
            cards.reduce((acc, row) => acc + Number(row.amount ?? 0), 0);
          const weighted = server?.weighted_amount ?? null;

          return (
            <div
              key={stage}
              className={`flex w-72 shrink-0 flex-col rounded-lg border p-2 transition-colors ${
                active && hovered === stage
                  ? "border-blue-400 bg-blue-50"
                  : "border-transparent bg-black/3"
              }`}
              onDragOver={(event) => {
                if (!active) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setHovered(stage);
              }}
              onDragLeave={() => setHovered((at) => (at === stage ? null : at))}
              onDrop={(event) => {
                event.preventDefault();
                drop(stage);
              }}
            >
              <div className="mb-2 flex items-center justify-between px-1">
                <Tag color={view.color} className="m-0!">
                  {view.label}
                </Tag>
                <Text type="secondary" className="text-right text-xs">
                  {mb.count(count)}
                  {sum > 0 && ` · ${formatAmount(sum)}`}
                  {weighted !== null && weighted > 0 && (
                    <span className="block">
                      {mb.weighted(formatAmount(weighted))}
                    </span>
                  )}
                </Text>
              </div>

              <div className="flex max-h-[62vh] flex-col gap-2 overflow-y-auto">
                {cards.length === 0 ? (
                  <Text
                    type="secondary"
                    className="px-1 py-4 text-center text-xs"
                  >
                    {mb.empty}
                  </Text>
                ) : (
                  cards.map((row) => (
                    <OpportunityCard
                      key={row.id}
                      opportunity={row}
                      canManage={canManage}
                      draggable={draggable(row)}
                      busy={busyId === row.id}
                      onDragStart={() => setDragging(row)}
                      onDragEnd={() => {
                        setDragging(null);
                        setHovered(null);
                      }}
                      onWin={() => onWin(row)}
                      onLose={() => onLose(row)}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {total > rows.length && (
        <Text type="secondary" className="text-xs">
          {mb.pageNote(rows.length, total)}
        </Text>
      )}
    </div>
  );
}

/** ใบเดียวบนกระดาน — ข้อมูลเท่าที่ตัดสินใจได้โดยไม่ต้องเปิดหน้ารายละเอียด. */
function OpportunityCard({
  opportunity,
  canManage,
  draggable,
  busy,
  onDragStart,
  onDragEnd,
  onWin,
  onLose,
}: {
  opportunity: OpportunityRow;
  canManage: boolean;
  draggable: boolean;
  busy: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onWin: () => void;
  onLose: () => void;
}) {
  return (
    <Card
      size="small"
      className={`${draggable ? "cursor-grab" : ""} ${busy ? "opacity-50" : ""}`}
      styles={{ body: { padding: 10 } }}
      draggable={draggable}
      onDragStart={(event) => {
        // Firefox ไม่เริ่มลากเลยถ้าไม่มี payload
        event.dataTransfer.setData("text/plain", opportunity.id);
        event.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
    >
      <Space orientation="vertical" size={2} className="w-full">
        <Link
          href={ROUTES.opportunityDetail(opportunity.id)}
          className="font-medium"
        >
          {opportunity.title}
        </Link>
        <Text type="secondary" className="text-xs">
          {opportunity.opportunityCode}
        </Text>

        <div className="text-xs">
          <OpportunityParty row={opportunity} />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span>
            {formatAmount(opportunity.amount)} {opportunity.currency}
          </span>
          {opportunity.expectedCloseAt && (
            <Text type="secondary" className="text-xs">
              {m.columns.expectedClose}{" "}
              {dayjs(opportunity.expectedCloseAt).format("D MMM YY")}
            </Text>
          )}
        </div>

        {/* CD-65 — นัดติดตามเลยกำหนด / ดีลเงียบ */}
        {(opportunity.nextFollowUpAt || opportunity.staleAlertedAt) && (
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {opportunity.nextFollowUpAt && (
              <Text type="secondary" className="text-xs">
                {m.columns.nextFollowUp}{" "}
                {dayjs(opportunity.nextFollowUpAt).format("D MMM HH:mm")}
              </Text>
            )}
            <FollowUpTags row={opportunity} />
          </div>
        )}

        {canManage && isOpportunityOpen(opportunity.stage) && (
          <Space size={4} className="mt-1">
            <Link href={ROUTES.opportunityDetail(opportunity.id)}>
              <Button size="small">{m.detail.edit}</Button>
            </Link>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "win", label: m.detail.openSaleOrder },
                  { key: "lose", label: m.detail.lose, danger: true },
                ],
                onClick: ({ key }) => (key === "win" ? onWin() : onLose()),
              }}
            >
              <Button size="small" icon={<MoreOutlined />} />
            </Dropdown>
          </Space>
        )}
      </Space>
    </Card>
  );
}

/**
 * CD-74 — "เทียบกับเป้าของทีม": เป้าเดือนนี้ vs ยอดขายแล้ว และพยากรณ์ (ยอดแล้ว +
 * pipeline ถ่วงที่คาดว่าจะปิดในเดือน) — ตัวเลขชุดเดียวกับหน้าเป้าและพยากรณ์ (CD-82).
 */
function PipelineTargets({ targets }: { targets: SalesTargetRow[] }) {
  return (
    <Card size="small">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Text strong className="text-sm">
          {mb.targetTitle(targets[0].period)}
        </Text>
        <Link href={ROUTES.salesTargets} className="text-xs">
          {mb.targetLink}
        </Link>
      </div>
      <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
        {targets.map((target) => (
          <div key={target.id}>
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <Text>{target.subject_name}</Text>
              <Text type="secondary">
                {mb.targetLine(
                  formatAmount(target.actual),
                  formatAmount(target.forecast),
                  formatAmount(target.amount),
                )}
              </Text>
            </div>
            {/* แถบเข้ม = ขายแล้ว, แถบจาง = พยากรณ์ */}
            <Progress
              size="small"
              percent={Math.min(target.forecast_pct ?? 0, 100)}
              success={{ percent: Math.min(target.attainment_pct ?? 0, 100) }}
              format={() => `${target.forecast_pct ?? 0}%`}
            />
          </div>
        ))}
      </div>
    </Card>
  );
}
