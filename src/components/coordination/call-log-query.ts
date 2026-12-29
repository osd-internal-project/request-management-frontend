import {
  dateRange,
  PAGE_SIZE,
  queryOf,
  readParams,
  statusQuery,
  type SearchParams,
} from "./list-query";

const KEYS = [
  "tab",
  "q",
  "status",
  "type",
  "channel",
  "date",
  "from",
  "to",
  "sort",
  "page",
] as const;
export type CallLogParams = Partial<Record<(typeof KEYS)[number], string>>;
export const DEFAULT_CALL_LOG_SORT = "-contacted_at";

export const readCallLogParams = (search: SearchParams): CallLogParams =>
  readParams(KEYS, search);

/** What the backend is asked for. */
export const callLogQuery = (params: CallLogParams): URLSearchParams =>
  queryOf({
    tab: params.tab === "all" ? "all" : "mine",
    q: params.q,
    status: statusQuery(params.status),
    type_id: params.type,
    channel_id: params.channel,
    ...dateRange(params),
    sort: params.sort ?? DEFAULT_CALL_LOG_SORT,
    page: params.page ?? "1",
    page_size: String(PAGE_SIZE),
  });
