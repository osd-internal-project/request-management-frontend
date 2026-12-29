import type {
  AssetChoice,
  ContractChoice,
  LocationChoice,
} from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";

const m = messages.callLogs;

/** Fixed, so the server's render and the browser's agree whatever zone each runs in. */
const ZONE = { timeZone: "Asia/Bangkok" } as const;

const day = (at: Date) => at.toLocaleDateString("en-CA", ZONE);

export const timeOf = (iso: string | Date) =>
  new Date(iso).toLocaleTimeString("th-TH", {
    ...ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });

/** `วันนี้ 15:00 น.` · `พฤ. 24 ธ.ค. 15:00 น.` · the year too once it is not this one. */
export function when(iso: string | Date): string {
  const at = new Date(iso);
  const now = new Date();
  if (day(at) === day(now)) return m.today(timeOf(at));
  const sameYear = day(at).slice(0, 4) === day(now).slice(0, 4);
  const date = at.toLocaleDateString("th-TH", {
    ...ZONE,
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "2-digit" }),
  });
  const weekday = m.weekdays[new Date(`${day(at)}T00:00:00Z`).getUTCDay()];
  return m.at(`${weekday} ${date}`, timeOf(at));
}

/** `25 ธ.ค. 11:30–12:00`, with the second day too when it runs past midnight. */
export function period(start: string, end: string): string {
  const date = (iso: string) =>
    new Date(iso).toLocaleDateString("th-TH", {
      ...ZONE,
      day: "numeric",
      month: "short",
    });
  const until =
    date(start) === date(end) ? timeOf(end) : `${date(end)} ${timeOf(end)}`;
  return `${date(start)} ${timeOf(start)}–${until}`;
}

export const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString("th-TH", {
    ...ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/** `2 ชม. 30 นาที`. Never rolled into days: how long one is depends on the calendar. */
export function workingTime(ms: number): string {
  const total = Math.round(ms / 60_000);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [
    hours > 0 && m.hours(hours),
    (minutes > 0 || !hours) && m.minutes(minutes),
  ]
    .filter(Boolean)
    .join(" ");
}

/** The time a symptom or job type allows: `4 ชม.` · `2 วันทำการ`. */
export const allowance = (hours: number, coverage: "24" | "8"): string =>
  coverage === "24" ? m.hours(hours) : m.workdays(hours / 8);

export const locationUse = ({
  isBilling,
  isSite,
}: Pick<LocationChoice, "isBilling" | "isSite">): string | null =>
  isBilling && isSite
    ? m.locationUse.both
    : isBilling
      ? m.locationUse.billing
      : isSite
        ? m.locationUse.site
        : null;

export const assetLine = (asset: AssetChoice): string =>
  [
    asset.model && m.asset.model(asset.model),
    asset.productCode && m.asset.partNo(asset.productCode),
    asset.serialNo && m.asset.serialNo(asset.serialNo),
    asset.coveredUntil
      ? m.asset.covered(dateOf(asset.coveredUntil))
      : m.asset.notCovered,
  ]
    .filter(Boolean)
    .join(", ");

export const contractLine = (contract: ContractChoice): string =>
  m.contractLine({
    kind: messages.contracts.kind[contract.kind] ?? contract.kind,
    startOn: contract.startOn ? dateOf(contract.startOn) : m.none,
    status: messages.contracts.status[contract.status] ?? contract.status,
  });

export const branchOf = (customer: {
  branchCode: string;
  branchName: string | null;
}): string =>
  customer.branchName ??
  (customer.branchCode === "00000" ? m.fields.headOffice : customer.branchCode);

export const mapUrl = (place: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
