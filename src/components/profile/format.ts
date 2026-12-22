import dayjs from "dayjs";

/** Server and browser must print the same day, whatever zone either runs in. */
const ZONE = "Asia/Bangkok";

export function thaiDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: ZONE,
  });
}

export function thaiDateTime(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: ZONE,
  });
}

/** Whole years and months worked; null before the first full month. */
export function tenure(
  startIso: string | null,
  now: Date = new Date(),
): { years: number; months: number } | null {
  if (!startIso) return null;
  const months = dayjs(now).diff(dayjs(startIso), "month");
  if (months < 1) return null;
  return { years: Math.floor(months / 12), months: months % 12 };
}

/** The first letter shown when there is no picture. */
export function initialOf(name: string): string {
  return name.trim().charAt(0);
}
