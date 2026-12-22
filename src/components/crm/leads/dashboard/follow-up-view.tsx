"use client";

import { useState } from "react";
import { Card, Empty, Select, Table, Tabs } from "antd";
import type { TableColumnsType } from "antd";
import Text from "antd/es/typography/Text";
import type {
  LeadDashFollowUpRow,
  LeadFollowUpCenter,
} from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { count, formatDate } from "./format";
import {
  ActivityTable,
  Definitions,
  Figure,
  LeadLink,
  LeadStatusTag,
} from "./shared";

const m = messages.leadDashboards;
const f = m.followUp;
const MEETING_TYPES = ["meeting", "visit"];
const ALL = "__all__";

/**
 * รายการทำงานของ Follow-up & Action Center. ช่วงรายงานมีผลกับ Activity Tracker
 * นัดเข้าพบ และกิจกรรมล่าสุด; งานเกินกำหนดรวมและลูกค้าที่ต้องติดตามด่วนไม่ขึ้นกับช่วง.
 */
export function FollowUpView({ data }: { data: LeadFollowUpCenter }) {
  const [status, setStatus] = useState(ALL);
  const { statuses } = data;
  const tracker = data.activity_tracker;
  const overdue = tracker.filter((row) => row.status === "overdue");
  // นัดหมายที่กำลังจะถึง = ทุกชนิดกิจกรรมที่นัดไว้และยังไม่ทำ (โทร อีเมล งาน
  // ฯลฯ ไม่เฉพาะการเข้าพบ) ใกล้สุดก่อน · เข้าพบแล้ว = เฉพาะนัดหมาย/เข้าพบที่ทำแล้ว
  // ล่าสุดก่อน (tracker เรียงใหม่สุดก่อนอยู่แล้ว)
  const booked = tracker
    .filter((row) => row.status === "pending")
    .slice()
    .reverse();
  const visited = tracker.filter(
    (row) => MEETING_TYPES.includes(row.type) && row.status === "completed",
  );
  const shown =
    status === ALL ? tracker : tracker.filter((row) => row.status === status);

  const urgentColumns: TableColumnsType<LeadDashFollowUpRow> = [
    {
      title: m.columns.customer,
      render: (_, row) => (
        <LeadLink id={row.id} code={row.lead_code} name={row.name} />
      ),
    },
    {
      title: m.columns.owner,
      render: (_, row) => row.owner_name ?? m.unassigned,
    },
    {
      title: m.columns.status,
      dataIndex: "status",
      render: (code: string) => (
        <LeadStatusTag code={code} statuses={statuses} />
      ),
    },
    {
      title: m.columns.silentDays,
      dataIndex: "days_since_contact",
      align: "right",
      render: (days: number) => <Text type="danger">{m.days(days)}</Text>,
    },
    {
      title: m.columns.lastContact,
      dataIndex: "last_activity_at",
      render: (value: string | null) => (
        <span className="whitespace-nowrap">
          {value ? formatDate(value) : m.neverContacted}
        </span>
      ),
    },
    {
      title: m.columns.lastSubject,
      render: (_, row) => (
        <div className="max-w-md min-w-48">
          {row.last_subject ?? "—"}
          {row.last_notes && (
            <Text
              type="secondary"
              className="block text-xs whitespace-pre-wrap"
            >
              {row.last_notes}
            </Text>
          )}
        </div>
      ),
    },
    {
      title: m.columns.nextAction,
      render: (_, row) =>
        row.next_action ? (
          <div className="min-w-40">
            {row.next_action}
            {row.next_action_at && (
              <Text type="secondary" className="block text-xs">
                {formatDate(row.next_action_at)}
              </Text>
            )}
          </div>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Figure
          label={f.overdue}
          value={count(overdue.length)}
          tone={overdue.length ? "danger" : undefined}
          hint={f.overdueHint(data.overdue_activities_total)}
        />
        <Figure
          label={f.upcomingVisits}
          value={count(booked.length)}
          hint={f.upcomingHint}
        />
        <Figure label={f.visitedCount} value={count(visited.length)} />
        <Figure
          label={f.urgent}
          value={count(data.follow_ups.length)}
          tone={data.follow_ups.length ? "warning" : undefined}
          hint={f.urgentHint(data.follow_up_days)}
        />
      </div>

      <Card size="small">
        <Tabs
          items={[
            {
              key: "tracker",
              label: `${f.tabs.tracker} · ${count(tracker.length)}`,
              children: (
                <div className="flex flex-col gap-3">
                  <Select
                    aria-label={f.statusFilter}
                    className="w-48"
                    value={status}
                    onChange={setStatus}
                    options={[
                      { value: ALL, label: f.allStatuses },
                      ...Object.entries(m.activityStatus).map(
                        ([value, label]) => ({ value, label }),
                      ),
                    ]}
                  />
                  <ActivityTable
                    rows={shown}
                    statuses={statuses}
                    empty={f.emptyTracker}
                  />
                </div>
              ),
            },
            {
              key: "visits",
              label: `${f.tabs.visits} · ${count(booked.length + visited.length)}`,
              children: (
                <div className="flex flex-col gap-4">
                  <div>
                    <Text strong className="mb-2 block text-sm">
                      {f.booked} · {count(booked.length)}
                    </Text>
                    <ActivityTable
                      rows={booked}
                      statuses={statuses}
                      empty={f.emptyBooked}
                      pageSize={10}
                    />
                  </div>
                  <div>
                    <Text strong className="mb-2 block text-sm">
                      {f.visited} · {count(visited.length)}
                    </Text>
                    <ActivityTable
                      rows={visited}
                      statuses={statuses}
                      empty={m.visits.emptyRecent}
                      pageSize={10}
                    />
                  </div>
                </div>
              ),
            },
            {
              key: "urgent",
              label: `${f.tabs.urgent} · ${count(data.follow_ups.length)}`,
              children: (
                <Table<LeadDashFollowUpRow>
                  rowKey="id"
                  size="small"
                  scroll={{ x: true }}
                  pagination={
                    data.follow_ups.length > 20
                      ? { pageSize: 20, size: "small" }
                      : false
                  }
                  dataSource={data.follow_ups}
                  columns={urgentColumns}
                  locale={{
                    emptyText: <Empty description={f.emptyUrgent} />,
                  }}
                />
              ),
            },
            {
              key: "latest",
              label: `${f.tabs.latest} · ${count(data.latest_activities.length)}`,
              children: (
                <ActivityTable
                  rows={data.latest_activities}
                  statuses={statuses}
                  empty={f.emptyLatest}
                  dateColumn="logged_at"
                />
              ),
            },
          ]}
        />
      </Card>

      <Text type="secondary" className="text-xs">
        {m.period.note}
      </Text>
      <Definitions />
    </div>
  );
}
