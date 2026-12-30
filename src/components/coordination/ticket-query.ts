import type { TicketTab } from "@/lib/api/tickets/types";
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
  "due",
  "assignee",
  "request_type",
  "priority",
  "requester",
  "customer",
  "branches",
  "date",
  "from",
  "to",
  "sort",
  "page",
] as const;
export type TicketParams = Partial<Record<(typeof KEYS)[number], string>>;

export const TICKET_TABS: readonly TicketTab[] = [
  "mine",
  "team",
  "opened",
  "all",
];
export const DEFAULT_TICKET_SORT = "due";

export const readTicketParams = (search: SearchParams): TicketParams =>
  readParams(KEYS, search);

export const ticketTab = (
  params: TicketParams,
  fallback: TicketTab,
): TicketTab => TICKET_TABS.find((tab) => tab === params.tab) ?? fallback;

/** What the backend is asked for. */
export const ticketQuery = (
  params: TicketParams,
  fallback: TicketTab,
): URLSearchParams =>
  queryOf({
    tab: ticketTab(params, fallback),
    q: params.q,
    status: statusQuery(params.status),
    due: params.due,
    assignee: params.assignee,
    request_type: params.request_type,
    priority_id: params.priority,
    requester: params.requester,
    customer_id: params.customer,
    branches: params.branches,
    ...dateRange(params),
    sort: params.sort ?? DEFAULT_TICKET_SORT,
    page: params.page ?? "1",
    page_size: String(PAGE_SIZE),
  });
