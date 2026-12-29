"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  Card,
  ConfigProvider,
  DatePicker,
  Empty,
  Grid,
  Input,
  Pagination,
  Select,
  Spin,
  Table,
  Tabs,
  Tag,
} from "antd";
import type { ColumnType } from "antd/es/table";
import Text from "antd/es/typography/Text";
import dayjs from "dayjs";
import { PageHeader } from "@/components/admin/page-header";
import { SearchSelect } from "@/components/ui/search-select";
import type {
  CallLogFormOptions,
  CallLogList,
  CallLogListItem,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import {
  DEFAULT_SORT,
  DEFAULT_STATUS,
  PAGE_SIZE,
  type ListParams,
  type SORT_FIELDS,
} from "./call-log-query";
import { timeOf, when } from "./format";

const m = messages.callLogs;
const f = m.filters;
const SEARCH_DELAY_MS = 400;
const DAY = "YYYY-MM-DD";

/** Filters that make an empty list the filters' doing, not a quiet day. */
const NARROWING = ["q", "status", "type", "channel", "date"] as const;

function StatusTag({ status }: { readonly status: CallLogListItem["status"] }) {
  return (
    <Tag color={m.statusColor[status]} className="me-0!">
      {m.status[status]}
    </Tag>
  );
}

const customerLine = (row: CallLogListItem) =>
  [row.contactName, row.contactPhone].filter(Boolean).join(" ");
const customerName = (row: CallLogListItem) =>
  [row.customerName ?? m.unknownCustomer, row.branchName]
    .filter(Boolean)
    .join(" · ");

export function CallLogListView({
  params,
  list,
  options,
  asOf,
  canRecord,
}: {
  readonly params: ListParams;
  readonly list: CallLogList;
  readonly options: CallLogFormOptions;
  /** When the server read this page. */
  readonly asOf: string;
  readonly canRecord: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const isPhone = Grid.useBreakpoint().md === false;
  const [search, setSearch] = useState(params.q ?? "");
  const tab = params.tab === "all" ? "all" : "mine";
  const sort = params.sort ?? DEFAULT_SORT;
  const status = params.status ?? DEFAULT_STATUS;
  const badRange =
    params.date === "custom" &&
    Boolean(params.from && params.to && params.from > params.to);

  /** Any change but the page itself goes back to page 1. */
  function change(next: ListParams) {
    const merged = { ...params, page: undefined, ...next };
    const query = new URLSearchParams(
      Object.entries(merged).filter((entry): entry is [string, string] =>
        Boolean(entry[1]),
      ),
    );
    startTransition(() =>
      router.replace(`${ROUTES.callLogs}${query.size ? `?${query}` : ""}`, {
        scroll: false,
      }),
    );
  }

  // The debounced search must merge into the filters as they are when it
  // fires, not as they were when the key was pressed.
  const latestChange = useRef(change);
  useEffect(() => {
    latestChange.current = change;
  });
  const searched = params.q ?? "";
  useEffect(() => {
    const wanted = search.trim();
    if (wanted === searched) return;
    const timer = setTimeout(
      () => latestChange.current({ q: wanted || undefined }),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [search, searched]);

  // Coming back to the page reads it again; filters and page stay.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible")
        startTransition(() => router.refresh());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  const sorter = (
    field: (typeof SORT_FIELDS)[number],
  ): ColumnType<CallLogListItem> => ({
    key: field,
    sorter: true,
    // The repeated first step skips antd's "unsorted": a list is always in some order.
    sortDirections: ["ascend", "descend", "ascend"],
    sortOrder:
      sort === field ? "ascend" : sort === `-${field}` ? "descend" : null,
  });
  const columns: ColumnType<CallLogListItem>[] = [
    {
      title: m.columns.no,
      ...sorter("no"),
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
      ...sorter("customer"),
      render: (_, row) => (
        <>
          {customerName(row)}
          <Below>{customerLine(row)}</Below>
        </>
      ),
    },
    {
      title: m.columns.type,
      ...sorter("type"),
      render: (_, row) => (
        <>
          {row.typeName}
          <Below>{row.channelName}</Below>
        </>
      ),
    },
    {
      title: m.columns.contactedAt,
      ...sorter("contacted_at"),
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
      ...sorter("follow_up_at"),
      className: "whitespace-nowrap",
      render: (_, row) =>
        row.followUpAt ? (
          when(row.followUpAt)
        ) : (
          <Text type="secondary">{m.none}</Text>
        ),
    },
    {
      title: m.columns.status,
      ...sorter("status"),
      render: (_, row) => <StatusTag status={row.status} />,
    },
  ];

  const filtered = NARROWING.some((key) => params[key]);
  const empty = (
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={filtered ? m.emptyFiltered : m.emptyPending}
    >
      {filtered && (
        <Button
          type="link"
          onClick={() => {
            setSearch("");
            change({
              q: undefined,
              status: undefined,
              type: undefined,
              channel: undefined,
              date: undefined,
              from: undefined,
              to: undefined,
            });
          }}
        >
          {f.clear}
        </Button>
      )}
    </Empty>
  );

  return (
    <ConfigProvider
      theme={
        isPhone
          ? {
              token: { controlHeight: 44 },
              components: { Pagination: { itemSize: 44 } },
            }
          : undefined
      }
    >
      <div className="flex flex-col gap-4">
        <PageHeader
          title={m.title}
          extra={
            canRecord && (
              <Button
                type="primary"
                onClick={() => router.push(ROUTES.callLogNew)}
              >
                {m.newTitle}
              </Button>
            )
          }
        />
        <Card styles={{ body: { padding: 0 } }}>
          <div className="grid grid-cols-1 gap-2 p-4 pb-2 md:grid-cols-2 xl:grid-cols-[minmax(240px,1.4fr)_repeat(4,minmax(0,1fr))]">
            <Input
              allowClear
              aria-label={f.search}
              placeholder={f.search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <Select<string[]>
              mode="multiple"
              maxTagCount="responsive"
              aria-label={f.status}
              placeholder={f.allStatuses}
              value={status === "all" ? [] : status.split(",")}
              onChange={(values) => change({ status: statusParam(values) })}
              options={[
                { value: DEFAULT_STATUS, label: f.pending },
                ...Object.entries(m.status).map(([value, label]) => ({
                  value,
                  label,
                })),
              ]}
            />
            <SearchSelect
              allowClear
              aria-label={m.fields.type}
              placeholder={f.type}
              value={params.type ?? null}
              onChange={(value) =>
                change({ type: (value as string | undefined) ?? undefined })
              }
              options={options.types.map((each) => ({
                value: each.id,
                label: each.name,
              }))}
            />
            <SearchSelect
              allowClear
              aria-label={m.fields.channel}
              placeholder={f.channel}
              value={params.channel ?? null}
              onChange={(value) =>
                change({ channel: (value as string | undefined) ?? undefined })
              }
              options={options.channels.map((each) => ({
                value: each.id,
                label: each.name,
              }))}
            />
            <Select
              aria-label={f.date}
              value={params.date ?? "all"}
              onChange={(value) =>
                change({
                  date: value === "all" ? undefined : value,
                  from: undefined,
                  to: undefined,
                })
              }
              options={Object.entries(f.dates).map(([value, label]) => ({
                value,
                label,
              }))}
            />
            <Select
              className="md:hidden!"
              aria-label={f.sort}
              value={sort}
              onChange={(value) => change({ sort: value })}
              options={[
                ...Object.entries(f.sorts).map(([value, label]) => ({
                  value,
                  label,
                })),
                ...(sort in f.sorts
                  ? []
                  : [{ value: sort, label: f.customSort }]),
              ]}
            />
          </div>
          {params.date === "custom" && (
            <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
              {(["from", "to"] as const).map((edge) => (
                <DatePicker
                  key={edge}
                  aria-label={`${f.date} ${f[edge]}`}
                  placeholder={f[edge]}
                  format="DD/MM/YYYY"
                  status={badRange ? "error" : undefined}
                  value={params[edge] ? dayjs(params[edge], DAY) : null}
                  onChange={(day) =>
                    change({ [edge]: day ? day.format(DAY) : undefined })
                  }
                />
              ))}
              {badRange && (
                <Text type="danger" role="alert">
                  {f.badRange}
                </Text>
              )}
            </div>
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
            scroll={{ x: 900 }}
            locale={{ emptyText: empty }}
            columns={columns}
            showSorterTooltip={false}
            onRow={(row) => ({
              onClick: () => router.push(ROUTES.callLogDetail(row.id)),
              className: "cursor-pointer",
            })}
            onChange={(_, __, sorted) => {
              const { columnKey, order } = Array.isArray(sorted)
                ? sorted[0]
                : sorted;
              change({
                sort: `${order === "descend" ? "-" : ""}${String(columnKey)}`,
              });
            }}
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
                      <StatusTag status={row.status} />
                    </span>
                    <Text type="secondary">{customerName(row)}</Text>
                    <span className="flex justify-between gap-3 text-xs">
                      <span>
                        {row.followUpAt
                          ? m.followUpOn(when(row.followUpAt))
                          : row.typeName}
                      </span>
                      <Text type="secondary" className="shrink-0 text-xs">
                        {row.callLogNo}
                      </Text>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Spin>

          {list.total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border-soft)] px-4 py-3">
              <Text type="secondary" className="text-xs">
                {m.range(
                  (list.page - 1) * PAGE_SIZE + 1,
                  Math.min(list.page * PAGE_SIZE, list.total),
                  list.total,
                )}
                <span className="ms-4">{m.asOf(timeOf(asOf))}</span>
              </Text>
              <Pagination
                hideOnSinglePage
                showSizeChanger={false}
                current={list.page}
                pageSize={PAGE_SIZE}
                total={list.total}
                onChange={(page) => change({ page: String(page) })}
              />
            </div>
          )}
        </Card>
      </div>
    </ConfigProvider>
  );
}

function Below({ children }: { readonly children: ReactNode }) {
  return children ? (
    <Text type="secondary" className="block text-xs">
      {children}
    </Text>
  ) : null;
}

/**
 * งานค้าง already means a set of statuses, so it stands alone: picking it drops
 * the others and picking another drops it. Nothing picked is every status.
 */
function statusParam(values: readonly string[]): string | undefined {
  const last = values.at(-1);
  if (!last) return "all";
  if (last === DEFAULT_STATUS) return undefined;
  return values.filter((value) => value !== DEFAULT_STATUS).join(",");
}
