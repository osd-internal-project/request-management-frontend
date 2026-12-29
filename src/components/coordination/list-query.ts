/** A list's filters as they stand in the address bar, so back and reload keep them. */
export const PAGE_SIZE = 10;
/** Work still to be done; what both lists open on. */
export const DEFAULT_STATUS = "pending";

export type SearchParams = Record<string, string | string[] | undefined>;

export function readParams<Key extends string>(
  keys: readonly Key[],
  search: SearchParams,
): Partial<Record<Key, string>> {
  return Object.fromEntries(
    keys.flatMap((key) => {
      const value = search[key];
      return typeof value === "string" && value ? [[key, value]] : [];
    }),
  ) as Partial<Record<Key, string>>;
}

export interface DateParams {
  date?: string;
  from?: string;
  to?: string;
}

const DAY_MS = 86_400_000;
const bangkokDay = (at: number) =>
  new Date(at).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

export function dateRange(params: DateParams): { from?: string; to?: string } {
  const now = Date.now();
  const today = bangkokDay(now);
  switch (params.date) {
    case "today":
      return { from: today, to: today };
    case "week":
      return { from: bangkokDay(now - 6 * DAY_MS), to: today };
    case "custom":
      return { from: params.from, to: params.to };
    default:
      return {};
  }
}

export const statusQuery = (status = DEFAULT_STATUS): string | undefined =>
  status === "all" ? undefined : status;

export const queryOf = (
  query: Record<string, string | undefined>,
): URLSearchParams =>
  new URLSearchParams(
    Object.entries(query).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
