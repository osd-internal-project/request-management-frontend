"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  App,
  Button,
  DatePicker,
  Empty,
  Input,
  Pagination,
  Select,
} from "antd";
import { CloseOutlined } from "@ant-design/icons";
import type { ColumnType } from "antd/es/table";
import Text from "antd/es/typography/Text";
import dayjs from "dayjs";
import { SearchSelect } from "@/components/ui/search-select";
import type { NamedOption } from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { downloadCsv } from "./api";
import { timeOf } from "./format";
import {
  DEFAULT_STATUS,
  PAGE_SIZE,
  queryOf,
  type DateParams,
} from "./list-query";

/** What the Call log list and the Ticket list both do with their filters. */
const m = messages.callLogs;
const f = m.filters;
const TYPING_DELAY_MS = 400;
const DAY = "YYYY-MM-DD";

/** On phones every control is tall enough for a finger. */
export const PHONE_THEME = {
  token: { controlHeight: 44 },
  components: { Pagination: { itemSize: 46 } },
};

/** The filters live in the address bar; changing one reads the page again. */
export function useListParams<Params extends { page?: string }>(
  route: string,
  params: Params,
) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Two filters changed in quick succession: the second must not undo the
  // first, whose page has not come back yet.
  const latest = useRef(params);
  useEffect(() => {
    if (!pending) latest.current = params;
  }, [params, pending]);

  /** Any change but the page itself goes back to page 1. */
  function change(next: Partial<Params>) {
    latest.current = { ...latest.current, page: undefined, ...next };
    const query = queryOf(latest.current);
    startTransition(() =>
      router.replace(`${route}${query.size ? `?${query}` : ""}`, {
        scroll: false,
      }),
    );
  }

  // Coming back to the page reads it again; filters and page stay.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible")
        startTransition(() => router.refresh());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [router]);

  return { pending, change };
}

/** The customer a list was opened for, from their page. */
export function CustomerFilter({
  name,
  withBranches,
  onClear,
}: {
  /** `null` = this person may not see the customer. */
  readonly name: string | null;
  readonly withBranches: boolean;
  readonly onClear: () => void;
}) {
  const text = f.customer(name ?? m.unknownCustomer, withBranches);
  return (
    <div className="px-4 pb-2">
      <Button
        icon={<CloseOutlined aria-hidden />}
        iconPlacement="end"
        aria-label={f.clearCustomer(text)}
        className="h-auto! max-w-full py-1! whitespace-normal! text-start!"
        onClick={onClear}
      >
        {text}
      </Button>
    </div>
  );
}

/** Filters once the typing stops. */
export function TextFilter({
  value = "",
  label,
  onChange,
}: {
  readonly value?: string;
  readonly label: string;
  readonly onChange: (value: string | undefined) => void;
}) {
  const [text, setText] = useState(value);
  // Cleared from outside: ล้างตัวกรอง empties the box as well.
  const [last, setLast] = useState(value);
  if (last !== value) {
    setLast(value);
    if (!value) setText("");
  }

  // Merges into the filters as they are when it fires, not as they were when
  // the key was pressed.
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    const wanted = text.trim();
    if (wanted === value) return;
    const timer = setTimeout(
      () => latest.current(wanted || undefined),
      TYPING_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [text, value]);

  return (
    <Input
      allowClear
      aria-label={label}
      placeholder={label}
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  );
}

export function StatusFilter({
  value = DEFAULT_STATUS,
  pendingLabel,
  statuses,
  onChange,
}: {
  readonly value?: string;
  readonly pendingLabel: string;
  readonly statuses: Readonly<Record<string, string>>;
  readonly onChange: (value: string | undefined) => void;
}) {
  return (
    <Select<string[]>
      mode="multiple"
      maxTagCount="responsive"
      aria-label={f.status}
      placeholder={f.allStatuses}
      value={value === "all" ? [] : value.split(",")}
      onChange={(values) => onChange(statusParam(values))}
      options={[
        { value: DEFAULT_STATUS, label: pendingLabel },
        ...Object.entries(statuses).map(([status, label]) => ({
          value: status,
          label,
        })),
      ]}
    />
  );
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

/** One value from a list, or none. */
export function PickFilter({
  value,
  label,
  options,
  onChange,
}: {
  readonly value?: string;
  readonly label: string;
  readonly options: readonly { value: string; label: string }[];
  readonly onChange: (value: string | undefined) => void;
}) {
  return (
    <SearchSelect<string | null>
      allowClear
      aria-label={label}
      placeholder={label}
      value={value ?? null}
      onChange={(next) => onChange(next ?? undefined)}
      options={[...options]}
    />
  );
}

export const choicesOf = (options: readonly NamedOption[]) =>
  options.map(({ id, name }) => ({ value: id, label: name }));

export function DateFilter({
  params,
  label,
  choices,
  onChange,
}: {
  readonly params: DateParams;
  readonly label: string;
  readonly choices: Readonly<Record<string, string>>;
  readonly onChange: (next: DateParams) => void;
}) {
  return (
    <Select
      aria-label={label}
      value={params.date ?? "all"}
      onChange={(value) =>
        onChange({
          date: value === "all" ? undefined : value,
          from: undefined,
          to: undefined,
        })
      }
      options={Object.entries(choices).map(([value, text]) => ({
        value,
        label: text,
      }))}
    />
  );
}

/** The two dates of เลือกช่วงเอง, on their own row. */
export function CustomRange({
  params,
  label,
  onChange,
}: {
  readonly params: DateParams;
  readonly label: string;
  readonly onChange: (next: DateParams) => void;
}) {
  if (params.date !== "custom") return null;
  const bad = Boolean(params.from && params.to && params.from > params.to);
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
      {(["from", "to"] as const).map((edge) => (
        <DatePicker
          key={edge}
          aria-label={`${label} ${f[edge]}`}
          placeholder={f[edge]}
          format="DD/MM/YYYY"
          status={bad ? "error" : undefined}
          value={params[edge] ? dayjs(params[edge], DAY) : null}
          onChange={(day) =>
            onChange({ [edge]: day ? day.format(DAY) : undefined })
          }
        />
      ))}
      {bad && (
        <Text type="danger" role="alert">
          {f.badRange}
        </Text>
      )}
    </div>
  );
}

/** Phones have no column headings to press. */
export function SortSelect({
  value,
  choices,
  onChange,
}: {
  readonly value: string;
  readonly choices: Readonly<Record<string, string>>;
  readonly onChange: (value: string) => void;
}) {
  return (
    <Select
      className="md:hidden!"
      aria-label={f.sort}
      value={value}
      onChange={onChange}
      options={[
        ...Object.entries(choices).map(([key, label]) => ({
          value: key,
          label,
        })),
        ...(value in choices ? [] : [{ value, label: f.customSort }]),
      ]}
    />
  );
}

/** A heading that sorts on the server. */
export function sortable<Row>(field: string, sort: string): ColumnType<Row> {
  return {
    key: field,
    sorter: true,
    // The repeated first step skips antd's "unsorted": a list is always in some order.
    sortDirections: ["ascend", "descend", "ascend"],
    sortOrder:
      sort === field ? "ascend" : sort === `-${field}` ? "descend" : null,
  };
}

/** `sort` for the heading just pressed. */
export function sortOf(
  sorted:
    | { columnKey?: unknown; order?: string | null }
    | { columnKey?: unknown; order?: string | null }[],
): string {
  const { columnKey, order } = Array.isArray(sorted) ? sorted[0] : sorted;
  return `${order === "descend" ? "-" : ""}${String(columnKey)}`;
}

export function EmptyList({
  text,
  onClear,
}: {
  readonly text: string;
  /** Present when filters are what emptied the list. */
  readonly onClear?: () => void;
}) {
  return (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={text}>
      {onClear && (
        <Button type="link" onClick={onClear}>
          {f.clear}
        </Button>
      )}
    </Empty>
  );
}

export function ListFooter({
  page,
  total,
  asOf,
  onPage,
}: {
  readonly page: number;
  readonly total: number;
  /** When the server read this page. */
  readonly asOf: string;
  readonly onPage: (page: string) => void;
}) {
  if (!total) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--app-border-soft)] px-4 py-3">
      <Text type="secondary" className="text-xs">
        {m.range(
          (page - 1) * PAGE_SIZE + 1,
          Math.min(page * PAGE_SIZE, total),
          total,
        )}
        <span className="ms-4">{m.asOf(timeOf(asOf))}</span>
      </Text>
      <Pagination
        hideOnSinglePage
        showSizeChanger={false}
        current={page}
        pageSize={PAGE_SIZE}
        total={total}
        onChange={(next) => onPage(String(next))}
      />
    </div>
  );
}

/** Every row the tab and filters give, not only the page on screen. */
export function ExportButton({
  resource,
  query,
  total,
}: {
  readonly resource: "call-logs" | "tickets";
  readonly query: URLSearchParams;
  readonly total: number;
}) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);

  async function run() {
    const wanted = new URLSearchParams(query);
    wanted.delete("page");
    wanted.delete("page_size");
    setBusy(true);
    const problem = await downloadCsv(`${resource}/export?${wanted}`);
    setBusy(false);
    if (problem) message.error(problem);
    else message.success(m.exported(total));
  }

  return (
    <Button loading={busy} disabled={!total} onClick={() => void run()}>
      {m.export}
    </Button>
  );
}

/** The second, quieter line of a cell. */
export function Below({ children }: { readonly children: ReactNode }) {
  return children ? (
    <Text type="secondary" className="block text-xs">
      {children}
    </Text>
  ) : null;
}
