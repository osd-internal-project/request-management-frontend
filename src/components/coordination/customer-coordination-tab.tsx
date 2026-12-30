"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Alert, Button, Card, Radio, Skeleton, Table } from "antd";
import Text from "antd/es/typography/Text";
import { appApi } from "@/lib/api/client";
import type { CustomerCoordination } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { CallLogStatusTag } from "./call-log-status-tag";
import { when } from "./format";
import { queryOf } from "./list-query";
import { TAP } from "./record-parts";
import { TicketStatusTag } from "./sla-badge";

const m = messages.customers.detail.coordination;
const none = messages.callLogs.none;

/** What this customer has contacted us about, what is still open, and what they use. */
export function CustomerCoordinationTab({
  customerId,
}: {
  readonly customerId: string;
}) {
  const [branches, setBranches] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    data: CustomerCoordination;
    branches: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void appApi<CustomerCoordination>(
      `customers/${customerId}/coordination?branches=${branches}`,
    ).then((result) => {
      if (!current) return;
      setError(result.ok ? null : result.message);
      if (result.ok) setLoaded({ data: result.data, branches });
    });
    return () => {
      current = false;
    };
  }, [customerId, branches, attempt]);

  if (error)
    return (
      <Alert
        type="error"
        showIcon
        title={m.loadFailed}
        description={error}
        action={
          <Button onClick={() => setAttempt(attempt + 1)}>{m.retry}</Button>
        }
      />
    );
  if (!loaded) return <Skeleton active paragraph={{ rows: 8 }} />;

  const { data } = loaded;
  /** The list this number was counted from. */
  const listOf = (route: string, status: string) =>
    `${route}?${queryOf({
      tab: "all",
      status,
      customer: customerId,
      branches: loaded.branches ? "true" : undefined,
    })}`;

  return (
    <div
      className="flex flex-col gap-4 transition-opacity"
      aria-busy={loaded.branches !== branches}
      style={{ opacity: loaded.branches === branches ? 1 : 0.6 }}
    >
      {data.branchCount > 0 && (
        <Radio.Group
          aria-label={m.scope}
          value={branches}
          onChange={(event) => setBranches(event.target.value as boolean)}
          options={[
            { value: false, label: m.onlyThis },
            { value: true, label: m.withBranches(data.branchCount) },
          ]}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        {data.tickets && (
          <RecordCard
            title={m.tickets(data.tickets.total)}
            all={listOf(ROUTES.tickets, "all")}
            counts={data.tickets.counts}
            labels={messages.tickets.status}
            href={(status) => listOf(ROUTES.tickets, status)}
            empty={m.noTickets}
          >
            {data.tickets.recent.map((ticket) => (
              <RecentRow
                key={ticket.id}
                href={ROUTES.ticketDetail(ticket.id)}
                subject={ticket.subject}
                tag={<TicketStatusTag status={ticket.status} />}
                facts={[
                  loaded.branches && (ticket.branchName ?? m.headOffice),
                  ticket.ticketNo,
                  ticket.assigneeName ?? messages.tickets.waitingTeam,
                  ticket.updatedAt && m.updated(when(ticket.updatedAt)),
                ]}
              />
            ))}
          </RecordCard>
        )}
        {data.callLogs && (
          <RecordCard
            title={m.callLogs(data.callLogs.total)}
            all={listOf(ROUTES.callLogs, "all")}
            counts={data.callLogs.counts}
            labels={messages.callLogs.status}
            href={(status) => listOf(ROUTES.callLogs, status)}
            empty={m.noCallLogs}
          >
            {data.callLogs.recent.map((log) => (
              <RecentRow
                key={log.id}
                href={ROUTES.callLogDetail(log.id)}
                subject={log.subject}
                tag={<CallLogStatusTag status={log.status} />}
                facts={[
                  loaded.branches && (log.branchName ?? m.headOffice),
                  log.callLogNo,
                  log.channelName,
                  when(log.contactedAt),
                ]}
              />
            ))}
          </RecordCard>
        )}
      </div>

      <Card size="small" title={m.services} styles={{ body: { padding: 0 } }}>
        <Table<CustomerCoordination["services"][number]>
          size="small"
          rowKey="name"
          dataSource={data.services}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: m.noServices }}
          columns={[
            { title: m.columns.service, dataIndex: "name" },
            {
              title: m.columns.inUse,
              dataIndex: "inUse",
              render: (count: number | null) =>
                count || (
                  <Text type="secondary">
                    {count === null ? m.hidden : m.notInUse}
                  </Text>
                ),
            },
            { title: m.columns.openTickets, dataIndex: "openTickets" },
            {
              title: m.columns.allTickets,
              dataIndex: "tickets",
              responsive: ["md"],
            },
            {
              title: m.columns.lastOpened,
              dataIndex: "lastOpenedAt",
              responsive: ["md"],
              render: (at: string | null) =>
                at ? when(at) : <Text type="secondary">{none}</Text>,
            },
          ]}
        />
      </Card>

      <Text type="secondary">{m.onlyVisible}</Text>
    </div>
  );
}

/** How many stand in each status — every number opens the list it counts. */
function RecordCard<Status extends string>({
  title,
  all,
  counts,
  labels,
  href,
  empty,
  children,
}: {
  readonly title: string;
  readonly all: string;
  readonly counts: Record<Status, number>;
  readonly labels: Record<Status, string>;
  readonly href: (status: Status) => string;
  readonly empty: string;
  readonly children: readonly ReactNode[];
}) {
  return (
    <Card
      size="small"
      title={title}
      extra={
        <Link href={all} className={TAP}>
          {m.seeAll}
        </Link>
      }
    >
      <ul className="m-0 mb-4 flex list-none flex-wrap gap-2 p-0">
        {(Object.keys(counts) as Status[]).map((status) => (
          <li key={status}>
            <Link
              href={href(status)}
              className="flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--app-border)] px-3 text-[var(--app-text)]! hover:border-[var(--app-primary)] md:min-h-8"
            >
              {labels[status]}
              <strong className="tabular-nums">{counts[status]}</strong>
            </Link>
          </li>
        ))}
      </ul>
      {children.length ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">{children}</ul>
      ) : (
        <Text type="secondary">{empty}</Text>
      )}
    </Card>
  );
}

function RecentRow({
  href,
  subject,
  tag,
  facts,
}: {
  readonly href: string;
  readonly subject: string;
  readonly tag: ReactNode;
  readonly facts: readonly (string | false | null)[];
}) {
  return (
    <li>
      <span className="flex items-center justify-between gap-2 md:items-start">
        <Link href={href} className={`min-w-0 break-words ${TAP}`}>
          {subject}
        </Link>
        {tag}
      </span>
      <Text type="secondary" className="block text-xs">
        {facts.filter(Boolean).join(" · ")}
      </Text>
    </li>
  );
}
