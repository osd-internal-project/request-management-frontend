/** The list's filters as they stand in the address bar, so back and reload keep them. */
export const PAGE_SIZE = 10;

export const SORT_FIELDS = [
  "no",
  "customer",
  "type",
  "contacted_at",
  "follow_up_at",
  "status",
] as const;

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
export type ListParams = Partial<Record<(typeof KEYS)[number], string>>;

/** Work still to be done; what the list opens on. */
export const DEFAULT_STATUS = "pending";
export const DEFAULT_SORT = "-contacted_at";

export function readListParams(
  search: Record<string, string | string[] | undefined>,
): ListParams {
  return Object.fromEntries(
    KEYS.flatMap((key) => {
      const value = search[key];
      return typeof value === "string" && value ? [[key, value]] : [];
    }),
  );
}

const DAY_MS = 86_400_000;
const bangkokDay = (at: number) =>
  new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

/** What the backend is asked for. */
export function toApiQuery(params: ListParams): URLSearchParams {
  const now = Date.now();
  const today = bangkokDay(now);
  const range =
    params.date === "today"
      ? { from: today, to: today }
      : params.date === "week"
        ? { from: bangkokDay(now - 6 * DAY_MS), to: today }
        : params.date === "custom"
          ? { from: params.from, to: params.to }
          : {};
  const status = params.status ?? DEFAULT_STATUS;
  const query = {
    tab: params.tab === "all" ? "all" : "mine",
    q: params.q,
    status: status === "all" ? undefined : status,
    type_id: params.type,
    channel_id: params.channel,
    ...range,
    sort: params.sort ?? DEFAULT_SORT,
    page: params.page ?? "1",
    page_size: String(PAGE_SIZE),
  };
  return new URLSearchParams(
    Object.entries(query).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
}
