"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, ConfigProvider, Grid, Spin, Table, Tabs } from "antd";
import type { ColumnType } from "antd/es/table";
import Text from "antd/es/typography/Text";
import { PageHeader } from "@/components/admin/page-header";
import type {
  CallLogList,
  CallLogListItem,
  CoordinationOptions,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import {
  callLogQuery,
  DEFAULT_CALL_LOG_SORT,
  type CallLogParams,
} from "./call-log-query";
import { CallLogStatusTag } from "./call-log-status-tag";
import { when } from "./format";
import {
  Below,
  choicesOf,
  CustomerFilter,
  CustomRange,
  DateFilter,
  EmptyList,
  ExportButton,
  ListFooter,
  PHONE_THEME,
  PickFilter,
  sortable,
  sortOf,
  SortSelect,
  StatusFilter,
  TextFilter,
  useListParams,
} from "./list-parts";

const m = messages.callLogs;
const f = m.filters;

/** Filters that make an empty list the filters' doing, not a quiet day. */
const NARROWING = [
  "q",
  "status",
  "type",
  "channel",
  "customer",
  "date",
] as const;
const CLEARED: CallLogParams = {
  q: undefined,
  status: undefined,
  type: undefined,
  channel: undefined,
  customer: undefined,
  branches: undefined,
  date: undefined,
  from: undefined,
  to: undefined,
};

const customerLine = (row: CallLogListItem) =>
  [row.contactName, row.contactPhone].filter(Boolean).join(" ");
const customerName = (row: CallLogListItem) =>
  [row.customerName ?? m.unknownCustomer, row.branchName]
    .filter(Boolean)
    .join(" · ");

function TicketCell({ ticket }: Pick<CallLogListItem, "ticket">) {
  if (!ticket) return <Text type="secondary">{m.none}</Text>;
  return (
    <>
      {ticket.id ? (
        <Link
          href={ROUTES.ticketDetail(ticket.id)}
          onClick={(event) => event.stopPropagation()}
        >
          {ticket.ticketNo}
        </Link>
      ) : (
        ticket.ticketNo
      )}
      <Below>{messages.tickets.status[ticket.status]}</Below>
    </>
  );
}

export function CallLogListView({
  params,
  list,
  options,
  asOf,
  canRecord,
  canExport,
}: {
  readonly params: CallLogParams;
  readonly list: CallLogList;
  readonly options: CoordinationOptions;
  /** When the server read this page. */
  readonly asOf: string;
  readonly canRecord: boolean;
  readonly canExport: boolean;
}) {
  const router = useRouter();
  const isPhone = Grid.useBreakpoint().md === false;
  const { pending, change } = useListParams(ROUTES.callLogs, params);
  const tab = params.tab === "all" ? "all" : "mine";
  const sort = params.sort ?? DEFAULT_CALL_LOG_SORT;

  const columns: ColumnType<CallLogListItem>[] = [
    {
      title: m.columns.no,
      ...sortable("no", sort),
      render: (_, row) => (
        <>
          <Link
            href={ROUTES.callLogDetail(row.id)}
            className="font-medium"
            onClick={(event) => event.stopPropagation()}
          >
            {row.subject}
          </Link>
          <Below>
            <span className="whitespace-nowrap">{row.callLogNo}</span>
          </Below>
        </>
      ),
    },
    {
      title: m.columns.customer,
      ...sortable("customer", sort),
      render: (_, row) => (
        <>
          {customerName(row)}
          <Below>{customerLine(row)}</Below>
        </>
      ),
    },
    {
      title: m.columns.type,
      ...sortable("type", sort),
      render: (_, row) => (
        <>
          {row.typeName}
          <Below>{row.channelName}</Below>
        </>
      ),
    },
    {
      title: m.columns.contactedAt,
      ...sortable("contacted_at", sort),
      className: "whitespace-nowrap",
      render: (_, row) => when(row.contactedAt),
    },
    ...(tab === "all"
      ? [
          {
            title: m.columns.owner,
            key: "owner",
            className: "whitespace-nowrap",
            render: (_: unknown, row: CallLogListItem) =>
              row.ownerName ?? m.none,
          },
        ]
      : []),
    {
      title: m.columns.followUp,
      ...sortable("follow_up_at", sort),
      className: "whitespace-nowrap",
      render: (_, row) =>
        row.followUpAt ? (
          when(row.followUpAt)
        ) : (
          <Text type="secondary">{m.none}</Text>
        ),
    },
    {
      title: m.columns.ticket,
      ...sortable("ticket", sort),
      className: "whitespace-nowrap",
      render: (_, row) => <TicketCell ticket={row.ticket} />,
    },
    {
      title: m.columns.status,
      ...sortable("status", sort),
      render: (_, row) => <CallLogStatusTag status={row.status} />,
    },
  ];

  const filtered = NARROWING.some((key) => params[key]);
  const empty = (
    <EmptyList
      text={filtered ? m.emptyFiltered : m.emptyPending}
      onClear={filtered ? () => change(CLEARED) : undefined}
    />
  );

  return (
    <ConfigProvider theme={isPhone ? PHONE_THEME : undefined}>
      <div className="flex flex-col gap-4">
        <PageHeader
          title={m.title}
          extra={
            <span className="flex flex-wrap gap-2">
              {canExport && (
                <ExportButton
                  resource="call-logs"
                  query={callLogQuery(params)}
                  total={list.total}
                />
              )}
              {canRecord && (
                <Button
                  type="primary"
                  onClick={() => router.push(ROUTES.callLogNew)}
                >
                  {m.newTitle}
                </Button>
              )}
            </span>
          }
        />
        <Card styles={{ body: { padding: 0 } }}>
          <div className="grid grid-cols-1 gap-2 p-4 pb-2 md:grid-cols-2 xl:grid-cols-[minmax(240px,1.4fr)_repeat(4,minmax(0,1fr))]">
            <TextFilter
              label={f.search}
              value={params.q}
              onChange={(q) => change({ q })}
            />
            <StatusFilter
              value={params.status}
              pendingLabel={f.pending}
              statuses={m.status}
              onChange={(status) => change({ status })}
            />
            <PickFilter
              label={f.type}
              value={params.type}
              options={choicesOf(options.types)}
              onChange={(type) => change({ type })}
            />
            <PickFilter
              label={f.channel}
              value={params.channel}
              options={choicesOf(options.channels)}
              onChange={(channel) => change({ channel })}
            />
            <DateFilter
              params={params}
              label={f.date}
              choices={f.dates}
              onChange={change}
            />
            <SortSelect
              value={sort}
              choices={f.sorts}
              onChange={(value) => change({ sort: value })}
            />
          </div>
          <CustomRange params={params} label={f.date} onChange={change} />
          {params.customer && (
            <CustomerFilter
              name={list.customerName}
              withBranches={params.branches === "true"}
              onClear={() =>
                change({ customer: undefined, branches: undefined })
              }
            />
          )}

          <Tabs
            className="px-4!"
            tabBarStyle={{ marginBottom: 0 }}
            activeKey={tab}
            onChange={(key) =>
              change({ tab: key === "all" ? "all" : undefined })
            }
            items={[
              { key: "mine", label: m.tabs.mine(list.counts.mine) },
              { key: "all", label: m.tabs.all(list.counts.all) },
            ]}
          />

          <Table<CallLogListItem>
            className="hidden md:block"
            size="small"
            rowKey="id"
            loading={pending}
            dataSource={list.data}
            pagination={false}
            scroll={{ x: 1000 }}
            locale={{ emptyText: empty }}
            columns={columns}
            showSorterTooltip={false}
            onRow={(row) => ({
              onClick: () => router.push(ROUTES.callLogDetail(row.id)),
              className: "cursor-pointer",
            })}
            onChange={(_, __, sorted) => change({ sort: sortOf(sorted) })}
          />

          <Spin spinning={pending} classNames={{ root: "md:hidden" }}>
            {list.data.length === 0 && <div className="py-6">{empty}</div>}
            <ul className="m-0 list-none p-0">
              {list.data.map((row) => (
                <li
                  key={row.id}
                  className="border-t border-[var(--app-border-soft)] first:border-t-0"
                >
                  <Link
                    href={ROUTES.callLogDetail(row.id)}
                    className="flex min-h-11 flex-col gap-1 px-4 py-3 text-[var(--app-text)]!"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 font-medium break-words">
                        {row.subject}
                      </span>
                      <CallLogStatusTag status={row.status} />
                    </span>
                    <Text type="secondary">{customerName(row)}</Text>
                    <span className="flex justify-between gap-3 text-xs">
                      <span>
                        {row.followUpAt
                          ? m.followUpOn(when(row.followUpAt))
                          : row.typeName}
                      </span>
                      <Text type="secondary" className="shrink-0 text-xs">
                        {row.ticket?.ticketNo ?? row.callLogNo}
                      </Text>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Spin>

          <ListFooter
            page={list.page}
            total={list.total}
            asOf={asOf}
            onPage={(page) => change({ page })}
          />
        </Card>
      </div>
    </ConfigProvider>
  );
}
