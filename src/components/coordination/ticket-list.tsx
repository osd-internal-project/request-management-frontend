"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  Card,
  ConfigProvider,
  Grid,
  Select,
  Spin,
  Table,
  Tabs,
} from "antd";
import type { ColumnType } from "antd/es/table";
import Text from "antd/es/typography/Text";
import { PageHeader } from "@/components/admin/page-header";
import type { CoordinationOptions } from "@/lib/api/call-logs/types";
import type {
  TicketAssignees,
  TicketList,
  TicketListItem,
  TicketTab,
} from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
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
import { SlaBadge, TicketStatusTag } from "./sla-badge";
import { REQUEST_TYPES } from "./ticket-job";
import {
  DEFAULT_TICKET_SORT,
  TICKET_TABS,
  ticketQuery,
  ticketTab,
  type TicketParams,
} from "./ticket-query";

const m = messages.tickets;
const f = m.filters;

/** Behind ตัวกรองอื่น. */
const MORE = ["request_type", "priority", "date", "requester"] as const;
const NARROWING = [
  "q",
  "status",
  "due",
  "assignee",
  "customer",
  ...MORE,
] as const;
const CLEARED: TicketParams = {
  q: undefined,
  status: undefined,
  due: undefined,
  assignee: undefined,
  request_type: undefined,
  priority: undefined,
  requester: undefined,
  customer: undefined,
  branches: undefined,
  date: undefined,
  from: undefined,
  to: undefined,
};

const customerName = (row: TicketListItem) =>
  [row.customerName ?? messages.callLogs.unknownCustomer, row.branchName]
    .filter(Boolean)
    .join(" · ");

/** The date under the badge: the appointment, or when a running clock runs out. */
function dueLine({ appointmentAt, sla, status }: TicketListItem) {
  const over = ["finished", "completed", "cancelled"].includes(status);
  if (appointmentAt && !over) return m.appointmentOn(when(appointmentAt));
  return sla?.state === "running" ? m.dueOn(when(sla.dueAt)) : null;
}

export function TicketListView({
  params,
  defaultTab,
  list,
  options,
  assignees,
  asOf,
  canCreate,
  canExport,
}: {
  readonly params: TicketParams;
  /** The tab a bare address opens: what this person comes here for. */
  readonly defaultTab: TicketTab;
  readonly list: TicketList;
  readonly options: CoordinationOptions;
  readonly assignees: TicketAssignees;
  /** When the server read this page; every deadline is measured against it. */
  readonly asOf: string;
  readonly canCreate: boolean;
  readonly canExport: boolean;
}) {
  const router = useRouter();
  const isPhone = Grid.useBreakpoint().md === false;
  const { pending, change } = useListParams(ROUTES.tickets, params);
  const moreCount = MORE.filter((key) => params[key]).length;
  const [more, setMore] = useState(moreCount > 0);
  const tab = ticketTab(params, defaultTab);
  const sort = params.sort ?? DEFAULT_TICKET_SORT;
  const now = Date.parse(asOf);

  const columns: ColumnType<TicketListItem>[] = [
    {
      title: m.columns.no,
      ...sortable("no", sort),
      render: (_, row) => (
        <>
          <Link
            href={ROUTES.ticketDetail(row.id)}
            className="font-medium"
            onClick={(event) => event.stopPropagation()}
          >
            {row.subject}
          </Link>
          <Below>
            <span className="whitespace-nowrap">{row.ticketNo}</span>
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
          <Below>{row.location}</Below>
        </>
      ),
    },
    {
      title: m.columns.job,
      ...sortable("job", sort),
      render: (_, row) => (
        <>
          {row.jobTypeName}
          <Below>{row.workTypeName}</Below>
        </>
      ),
    },
    {
      title: m.columns.createdAt,
      ...sortable("created_at", sort),
      className: "whitespace-nowrap",
      render: (_, row) => when(row.createdAt),
    },
    {
      title: m.columns.assignee,
      ...sortable("assignee", sort),
      render: (_, row) => (
        <>
          {row.assigneeName ?? <Text type="secondary">{m.waitingTeam}</Text>}
          <Below>{row.teamName}</Below>
        </>
      ),
    },
    {
      title: m.columns.status,
      ...sortable("status", sort),
      render: (_, row) => (
        <>
          <TicketStatusTag status={row.status} />
          <Below>{row.subStatusName}</Below>
        </>
      ),
    },
    {
      title: m.columns.due,
      ...sortable("due", sort),
      render: (_, row) => (
        <>
          <SlaBadge sla={row.sla} status={row.status} now={now} />
          <Below>{dueLine(row)}</Below>
        </>
      ),
    },
  ];

  const filtered = NARROWING.some((key) => params[key]);
  const empty = (
    <EmptyList
      text={filtered ? m.emptyFiltered : m.empty[tab]}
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
                  resource="tickets"
                  query={ticketQuery(params, defaultTab)}
                  total={list.total}
                />
              )}
              {canCreate && (
                <Button
                  type="primary"
                  onClick={() => router.push(ROUTES.ticketNew)}
                >
                  {m.newTitle}
                </Button>
              )}
            </span>
          }
        />
        <Card styles={{ body: { padding: 0 } }}>
          <div className="grid grid-cols-1 gap-2 p-4 pb-2 md:grid-cols-2 xl:grid-cols-[minmax(240px,1.4fr)_repeat(3,minmax(0,1fr))_auto]">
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
              label={f.due}
              value={params.due}
              options={Object.entries(f.dues).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={(due) => change({ due })}
            />
            <Select<string[]>
              mode="multiple"
              maxTagCount="responsive"
              showSearch={{ optionFilterProp: "label" }}
              aria-label={f.assignee}
              placeholder={f.assignee}
              value={params.assignee?.split(",") ?? []}
              onChange={(values) =>
                change({ assignee: values.join(",") || undefined })
              }
              options={[
                {
                  label: m.form.people,
                  options: [
                    { value: "none", label: f.unassigned },
                    ...assignees.people.map(({ id, name }) => ({
                      value: `user:${id}`,
                      label: name,
                    })),
                  ],
                },
                {
                  label: m.form.teams,
                  options: assignees.teams.map(({ id, name }) => ({
                    value: `team:${id}`,
                    label: name,
                  })),
                },
              ]}
            />
            <Button aria-expanded={more} onClick={() => setMore(!more)}>
              {f.more(moreCount)}
            </Button>
            {more && (
              <>
                <PickFilter
                  label={f.requestType}
                  value={params.request_type}
                  options={REQUEST_TYPES.map((value) => ({
                    value,
                    label: value,
                  }))}
                  onChange={(value) => change({ request_type: value })}
                />
                <PickFilter
                  label={f.priority}
                  value={params.priority}
                  options={choicesOf(options.priorities)}
                  onChange={(priority) => change({ priority })}
                />
                <DateFilter
                  params={params}
                  label={f.date}
                  choices={f.dates}
                  onChange={change}
                />
                <TextFilter
                  label={f.requester}
                  value={params.requester}
                  onChange={(requester) => change({ requester })}
                />
              </>
            )}
            <SortSelect
              value={sort}
              choices={f.sorts}
              onChange={(value) => change({ sort: value })}
            />
          </div>
          {more && (
            <CustomRange params={params} label={f.date} onChange={change} />
          )}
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
            onChange={(key) => change({ tab: key })}
            items={TICKET_TABS.map((key) => ({
              key,
              label: m.tab(m.tabs[key], list.counts[key]),
            }))}
          />

          <Table<TicketListItem>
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
              onClick: () => router.push(ROUTES.ticketDetail(row.id)),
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
                    href={ROUTES.ticketDetail(row.id)}
                    className="flex min-h-11 flex-col gap-1 px-4 py-3 text-[var(--app-text)]!"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 font-medium break-words">
                        {row.subject}
                      </span>
                      <SlaBadge sla={row.sla} status={row.status} now={now} />
                    </span>
                    <Text type="secondary">{customerName(row)}</Text>
                    <span className="flex items-center justify-between gap-3">
                      <TicketStatusTag status={row.status} />
                      <Text type="secondary" className="text-xs">
                        {row.assigneeName ?? m.waitingTeam} {row.ticketNo}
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
