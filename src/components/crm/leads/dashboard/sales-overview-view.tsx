"use client";

import { useState } from "react";
import Link from "next/link";
import { Card, Empty, Progress, Segmented, Table } from "antd";
import type { TableColumnsType } from "antd";
import Text from "antd/es/typography/Text";
import type {
  LeadDashEventLead,
  LeadDashPerformanceRow,
  LeadDashPipelineRow,
  LeadDashStatus,
  LeadExecutiveDashboard,
  LeadSalesOverview,
} from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { ownerLabel } from "./dashboard-filters";
import { baht, count, formatDate } from "./format";
import {
  ActivityTable,
  Definitions,
  Figure,
  LeadLink,
  LeadStatusTag,
} from "./shared";
import { WeeklyActivityChart } from "./weekly-activity-chart";

const m = messages.leadDashboards;

function Probability({ value }: { value: number }) {
  return (
    <div className="w-24">
      <Progress percent={value} size="small" />
    </div>
  );
}

function StatusBars({
  counts,
  statuses,
}: {
  counts: { status: string; count: number }[];
  statuses: LeadDashStatus[];
}) {
  const countOf = new Map(counts.map((row) => [row.status, row.count]));
  // ลำดับตามที่ผู้ดูแลตั้ง แล้วต่อด้วยรหัสที่ไม่อยู่ในชุด (ถ้ามี Lead ค้างอยู่)
  const rows = [
    ...statuses
      .filter((status) => countOf.get(status.code))
      .map((status) => status.code),
    ...counts
      .map((row) => row.status)
      .filter((code) => !statuses.some((status) => status.code === code)),
  ];
  const max = Math.max(...counts.map((row) => row.count), 0);

  if (!rows.length) return <Empty description={m.status.empty} />;

  return (
    <div className="flex flex-col gap-2">
      {rows.map((code) => {
        const value = countOf.get(code) ?? 0;
        return (
          <div key={code} className="flex items-center gap-2">
            <div className="w-56 shrink-0 truncate">
              <LeadStatusTag code={code} statuses={statuses} />
            </div>
            <div className="h-2 flex-1 overflow-hidden rounded bg-gray-100">
              <div
                className="h-full rounded bg-[#2a78d6]"
                style={{ width: `${(value / max) * 100}%` }}
              />
            </div>
            <Text strong className="w-10 text-right tabular-nums">
              {count(value)}
            </Text>
          </div>
        );
      })}
    </div>
  );
}

function Visits({
  visits,
  statuses,
}: {
  visits: LeadSalesOverview["visits"];
  statuses: LeadDashStatus[];
}) {
  const [days, setDays] = useState(30);
  const period = visits.periods.find((row) => row.days === days);
  const inWindow = <T extends { window: number }>(rows: T[]) =>
    rows.filter((row) => row.window <= days);

  return (
    <Card
      size="small"
      title={m.visits.title}
      extra={
        <Segmented
          size="small"
          value={days}
          onChange={(value) => setDays(Number(value))}
          options={visits.windows.map((window) => ({
            value: window,
            label: m.visits.window(window),
          }))}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <Text type="secondary" className="text-xs">
          {m.visits.subtitle}
        </Text>
        {period && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Figure
              label={m.visits.done}
              value={count(period.done)}
              hint={m.visits.doneHint(period.customers)}
              note={m.visits.prev(period.prev_done, period.change_pct)}
            />
            <Figure label={m.visits.upcoming} value={count(period.upcoming)} />
            <Figure
              label={m.visits.noVisit}
              value={count(period.active_no_visit)}
              tone={period.active_no_visit ? "warning" : undefined}
            />
          </div>
        )}

        <div>
          <Text strong className="mb-2 block text-sm">
            {m.visits.byOwner}
          </Text>
          <Table
            rowKey="owner_id"
            size="small"
            pagination={false}
            scroll={{ x: true }}
            dataSource={visits.by_owner.map((owner) => ({
              owner_id: owner.owner_id,
              owner_name: owner.owner_name,
              ...owner.periods.find((row) => row.days === days)!,
            }))}
            columns={[
              {
                title: m.columns.owner,
                render: (_, row) =>
                  ownerLabel({ id: row.owner_id, name: row.owner_name }),
              },
              {
                title: m.visits.done,
                dataIndex: "done",
                align: "right",
                render: count,
              },
              {
                title: m.columns.customer,
                dataIndex: "customers",
                align: "right",
                render: count,
              },
              {
                title: m.visits.upcoming,
                dataIndex: "upcoming",
                align: "right",
                render: count,
              },
              {
                title: m.visits.noVisit,
                dataIndex: "active_no_visit",
                align: "right",
                render: count,
              },
            ]}
          />
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <Text strong className="mb-2 block text-sm">
              {m.visits.upcomingList}
            </Text>
            <ActivityTable
              rows={inWindow(visits.upcoming)}
              statuses={statuses}
              empty={m.visits.emptyUpcoming}
              pageSize={8}
            />
          </div>
          <div>
            <Text strong className="mb-2 block text-sm">
              {m.visits.recentList}
            </Text>
            <ActivityTable
              rows={inWindow(visits.recent)}
              statuses={statuses}
              empty={m.visits.emptyRecent}
              pageSize={8}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}

function Performance({ rows }: { rows: LeadDashPerformanceRow[] }) {
  const number = (title: string, dataIndex: keyof LeadDashPerformanceRow) => ({
    title,
    dataIndex,
    align: "right" as const,
    render: count,
  });
  const columns: TableColumnsType<LeadDashPerformanceRow> = [
    {
      title: m.columns.owner,
      render: (_, row) =>
        ownerLabel({ id: row.owner_id, name: row.owner_name }),
    },
    number(m.columns.leads, "leads"),
    number(m.columns.activity30, "activity_30"),
    number(m.columns.activityTotal, "activity_total"),
    number(m.columns.meetings, "meetings"),
    number(m.columns.active, "active"),
    number(m.columns.proposalPlus, "proposal_plus"),
    number(m.columns.won, "won"),
    number(m.columns.lost, "lost"),
    {
      title: m.columns.followUp,
      dataIndex: "follow_up",
      align: "right",
      render: (value: number) =>
        value ? <Text type="danger">{count(value)}</Text> : count(value),
    },
    {
      title: m.columns.lastActivity,
      dataIndex: "last_activity_at",
      render: (value: string | null) => (
        <span className="whitespace-nowrap">{formatDate(value)}</span>
      ),
    },
  ];

  return (
    <Card size="small" title={m.performance.title}>
      <Text type="secondary" className="mb-2 block text-xs">
        {m.performance.subtitle}
      </Text>
      <Table<LeadDashPerformanceRow>
        rowKey="owner_id"
        size="small"
        pagination={false}
        scroll={{ x: true }}
        dataSource={rows}
        columns={columns}
        locale={{ emptyText: <Empty description={m.performance.empty} /> }}
      />
    </Card>
  );
}

function Pipeline({
  rows,
  statuses,
  followUpDays,
}: {
  rows: LeadDashPipelineRow[];
  statuses: LeadDashStatus[];
  followUpDays: number;
}) {
  const columns: TableColumnsType<LeadDashPipelineRow> = [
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
      title: m.columns.probability,
      dataIndex: "probability",
      render: (value: number) => <Probability value={value} />,
    },
    {
      title: m.columns.value,
      dataIndex: "value",
      align: "right",
      render: (value: number) => (value ? baht(value) : "—"),
    },
    {
      title: m.columns.activities,
      dataIndex: "activity_count",
      align: "right",
      render: count,
    },
    {
      title: m.columns.lastContact,
      render: (_, row) => (
        <span className="whitespace-nowrap">
          {row.last_activity_at ? (
            <Text
              type={
                row.days_since_contact > followUpDays ? "danger" : undefined
              }
            >
              {m.daysAgo(row.days_since_contact)}
            </Text>
          ) : (
            <Text type="warning">{m.neverContacted}</Text>
          )}
        </span>
      ),
    },
    {
      title: m.columns.nextAction,
      render: (_, row) =>
        row.next_action ? (
          <div className="min-w-44">
            {row.next_action}
            {row.next_action_at && (
              <Text type="secondary" className="block text-xs">
                {formatDate(row.next_action_at)}
              </Text>
            )}
          </div>
        ) : (
          <Text type="secondary">{row.last_subject ?? "—"}</Text>
        ),
    },
  ];

  return (
    <Card size="small" title={m.pipeline.title}>
      <Text type="secondary" className="mb-2 block text-xs">
        {m.pipeline.subtitle}
      </Text>
      <Table<LeadDashPipelineRow>
        rowKey="id"
        size="small"
        scroll={{ x: true }}
        pagination={rows.length > 20 ? { pageSize: 20, size: "small" } : false}
        dataSource={rows}
        columns={columns}
        locale={{ emptyText: <Empty description={m.pipeline.empty} /> }}
      />
    </Card>
  );
}

function EventLeads({
  rows,
  statuses,
}: {
  rows: LeadDashEventLead[];
  statuses: LeadDashStatus[];
}) {
  return (
    <Card size="small" title={m.eventLeads.title}>
      <Table<LeadDashEventLead>
        rowKey="id"
        size="small"
        scroll={{ x: true }}
        pagination={rows.length > 8 ? { pageSize: 8, size: "small" } : false}
        dataSource={rows}
        locale={{ emptyText: <Empty description={m.eventLeads.empty} /> }}
        columns={[
          {
            title: m.columns.customer,
            render: (_, row) => (
              <LeadLink id={row.id} code={row.lead_code} name={row.name} />
            ),
          },
          {
            title: m.columns.status,
            dataIndex: "status",
            render: (code: string) => (
              <LeadStatusTag code={code} statuses={statuses} />
            ),
          },
          {
            title: m.columns.activities,
            dataIndex: "activity_count",
            align: "right",
            render: count,
          },
          {
            title: m.columns.probability,
            dataIndex: "probability",
            render: (value: number) => <Probability value={value} />,
          },
        ]}
      />
    </Card>
  );
}

function isFull(
  data: LeadExecutiveDashboard | LeadSalesOverview,
): data is LeadSalesOverview {
  return "pipeline" in data;
}

/**
 * Sales Overview ฉบับเต็ม หรือฉบับย่อของผู้บริหาร — payload ฉบับย่อไม่มีรายคน
 * การเข้าพบ และ pipeline จึงไม่วาดส่วนนั้น. ลิงก์ข้ามหน้าแสดงเฉพาะที่ผู้ดูเปิดได้.
 */
export function SalesOverviewView({
  data,
  canOverview,
  canFollowUp,
}: {
  data: LeadExecutiveDashboard | LeadSalesOverview;
  /** หน้าผู้บริหาร: ผู้ดูเปิด Sales Overview ได้. */
  canOverview?: boolean;
  /** Sales Overview: ผู้ดูเปิด Follow-up ได้. */
  canFollowUp?: boolean;
}) {
  const { kpis, statuses } = data;
  const full = isFull(data);

  return (
    <div className="flex flex-col gap-4">
      {full && (
        <Text className="text-base">
          {m.headline(
            kpis.activity_30,
            kpis.active_customers,
            kpis.event_conversion,
          )}
        </Text>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Figure
          label={m.kpi.activity}
          value={count(kpis.activity_30)}
          hint={
            kpis.activity_change_pct === null
              ? m.kpi.noPrev
              : m.kpi.vsPrev(kpis.activity_change_pct)
          }
          note={m.kpi.activityHint(kpis.meetings_30)}
        />
        <Figure
          label={m.kpi.active}
          value={count(kpis.active_customers)}
          hint={m.kpi.activeHint(kpis.total_leads)}
        />
        <Figure
          label={m.kpi.pipeline}
          value={baht(kpis.pipeline_value)}
          hint={m.kpi.pipelineHint(
            kpis.pipeline_count,
            baht(kpis.pipeline_weighted),
          )}
        />
        <Figure
          label={m.kpi.wonLost}
          value={`${count(kpis.won)} / ${count(kpis.lost)}`}
          hint={m.kpi.winRate(kpis.win_rate)}
        />
        <Figure
          label={m.kpi.urgent}
          value={count(kpis.urgent_follow_up)}
          tone={kpis.urgent_follow_up ? "danger" : undefined}
          hint={m.kpi.urgentHint(data.follow_up_days, kpis.never_contacted_new)}
        />
        <Figure
          label={m.kpi.event}
          value={count(kpis.event_leads)}
          hint={m.kpi.eventHint(
            kpis.event_opportunities,
            kpis.event_conversion,
          )}
        />
      </div>

      {(canOverview || canFollowUp) && (
        <div className="flex flex-wrap gap-4 text-sm">
          {canOverview && (
            <Link href={ROUTES.leadSalesOverview}>{m.openOverview} →</Link>
          )}
          {canFollowUp && (
            <Link href={ROUTES.leadFollowUp}>{m.openFollowUp} →</Link>
          )}
        </div>
      )}

      <Card size="small" title={m.weekly.title}>
        <Text type="secondary" className="mb-3 block text-xs">
          {m.weekly.subtitle}
        </Text>
        <WeeklyActivityChart weeks={data.weekly_activity} />
      </Card>

      {full && <Visits visits={data.visits} statuses={statuses} />}
      {full && <Performance rows={data.performance} />}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card size="small" title={m.status.title}>
          <StatusBars counts={data.status_counts} statuses={statuses} />
        </Card>
        <EventLeads rows={data.event_leads} statuses={statuses} />
      </div>

      {full && (
        <Pipeline
          rows={data.pipeline}
          statuses={statuses}
          followUpDays={data.follow_up_days}
        />
      )}

      <Definitions />
    </div>
  );
}
