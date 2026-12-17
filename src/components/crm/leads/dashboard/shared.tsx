"use client";

import Link from "next/link";
import { Card, Collapse, Empty, Table, Tag } from "antd";
import type { TableColumnsType } from "antd";
import Text from "antd/es/typography/Text";
import type { LeadDashActivity, LeadDashStatus } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { ownerLabel } from "./dashboard-filters";
import { formatDateTime } from "./format";

const m = messages.leadDashboards;
const activityText = messages.sales.leads.detail.activities;

export function Figure({
  label,
  value,
  hint,
  note,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  /** บรรทัดที่สอง เช่น เทียบกับช่วงก่อน. */
  note?: string;
  tone?: "danger" | "warning";
}) {
  return (
    <Card size="small">
      <Text type="secondary" className="block text-xs">
        {label}
      </Text>
      <div className="text-2xl font-semibold tabular-nums">
        {tone ? <Text type={tone}>{value}</Text> : value}
      </div>
      {hint && (
        <Text type="secondary" className="block text-xs">
          {hint}
        </Text>
      )}
      {note && (
        <Text type="secondary" className="block text-xs">
          {note}
        </Text>
      )}
    </Card>
  );
}

/** ป้ายสถานะ Lead — ชื่อและสีจากชุดที่ผู้ดูแลตั้ง; รหัสที่ไม่อยู่ในชุดแสดงเป็นรหัส. */
export function LeadStatusTag({
  code,
  statuses,
}: {
  code: string;
  statuses: LeadDashStatus[];
}) {
  const status = statuses.find((row) => row.code === code);
  return <Tag color={status?.color}>{status?.name ?? code}</Tag>;
}

export function LeadLink({
  id,
  code,
  name,
}: {
  id: string;
  code: string | null;
  name: string;
}) {
  return (
    <div className="min-w-40">
      <Link href={ROUTES.leadDetail(id)}>{name}</Link>
      {code && (
        <Text type="secondary" className="block text-xs tabular-nums">
          {code}
        </Text>
      )}
    </div>
  );
}

export function ActivityStatusTag({ status }: { status: string }) {
  return (
    <Tag color={m.activityStatusColor[status]}>
      {m.activityStatus[status] ?? status}
    </Tag>
  );
}

/** ตารางกิจกรรม — ใช้ทั้ง Activity Tracker, นัดเข้าพบ และกิจกรรมล่าสุด. */
export function ActivityTable({
  rows,
  statuses,
  empty,
  dateColumn = "date",
  pageSize = 20,
}: {
  rows: LeadDashActivity[];
  statuses: LeadDashStatus[];
  empty: string;
  /** `logged_at` สำหรับรายการ "กิจกรรมล่าสุด" ที่เรียงตามเวลาบันทึก. */
  dateColumn?: "date" | "logged_at";
  pageSize?: number;
}) {
  const columns: TableColumnsType<LeadDashActivity> = [
    {
      title: dateColumn === "date" ? m.columns.date : m.columns.loggedAt,
      dataIndex: dateColumn,
      render: (value: string) => (
        <span className="whitespace-nowrap">{formatDateTime(value)}</span>
      ),
    },
    {
      title: m.columns.customer,
      render: (_, row) => (
        <LeadLink id={row.lead_id} code={row.lead_code} name={row.lead_name} />
      ),
    },
    {
      title: m.columns.type,
      dataIndex: "type",
      render: (type: string) => (
        <span className="whitespace-nowrap">
          {activityText.type[type] ?? type}
        </span>
      ),
    },
    {
      title: m.columns.subject,
      dataIndex: "subject",
      // ตารางเลื่อนแนวนอนได้ — หัวข้อต้องไม่ถูกบีบจนตัดทีละคำ
      render: (subject: string) => <div className="min-w-48">{subject}</div>,
    },
    {
      title: m.columns.activityStatus,
      dataIndex: "status",
      render: (status: string) => <ActivityStatusTag status={status} />,
    },
    {
      title: m.columns.outcome,
      dataIndex: "outcome",
      render: (outcome: string | null) =>
        outcome ? (
          <Tag color={activityText.outcomeColor[outcome]}>
            {activityText.outcome[outcome] ?? outcome}
          </Tag>
        ) : (
          "—"
        ),
    },
    {
      title: m.columns.owner,
      render: (_, row) => (
        <span className="whitespace-nowrap">
          {ownerLabel({ id: row.owner_id, name: row.owner_name })}
        </span>
      ),
    },
    {
      title: m.columns.status,
      dataIndex: "lead_status",
      render: (code: string) => (
        <LeadStatusTag code={code} statuses={statuses} />
      ),
    },
  ];

  return (
    <Table<LeadDashActivity>
      rowKey="id"
      size="small"
      dataSource={rows}
      columns={columns}
      scroll={{ x: true }}
      pagination={rows.length > pageSize ? { pageSize, size: "small" } : false}
      locale={{ emptyText: <Empty description={empty} /> }}
    />
  );
}

export function Definitions() {
  return (
    <Collapse
      size="small"
      items={[
        {
          key: "definitions",
          label: m.definitions.title,
          children: (
            <dl className="flex flex-col gap-1.5 text-sm">
              {m.definitions.items.map(([term, description]) => (
                <div key={term}>
                  <dt className="inline font-semibold">{term}</dt>
                  <dd className="inline"> = {description}</dd>
                </div>
              ))}
            </dl>
          ),
        },
      ]}
    />
  );
}
