/**
 * ช่วงรายงานของหน้า Follow-up และ Weekly Summary — วันเต็มตามเวลาไทย ส่งให้ API
 * เป็น `from` / `to` (YYYY-MM-DD นับรวมสองปลาย). สัปดาห์เริ่มวันจันทร์.
 *
 * คำนวณบน server จากนาฬิกาเดียวกับ API ไม่ใช่เขตเวลาของเครื่องผู้ใช้ — ไม่มี
 * `next/headers` ที่นี่ จึงใช้ได้ทั้งหน้า (server) และตัวกรอง (client).
 */
export const PERIOD_PRESETS = [
  "this_week",
  "next_week",
  "last_week",
  "last30",
  "this_month",
  "last_month",
  "custom",
] as const;

export type PeriodPreset = (typeof PERIOD_PRESETS)[number];

export interface DateRange {
  from: string;
  to: string;
}

const DAY_MS = 86_400_000;
const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parsePreset(value: string | undefined): PeriodPreset | null {
  return (PERIOD_PRESETS as readonly string[]).includes(value ?? "")
    ? (value as PeriodPreset)
    : null;
}

/** ช่วงที่ครบและไม่กลับหัว หรือ null. */
export function customRange(
  from: string | undefined,
  to: string | undefined,
): DateRange | null {
  if (!from || !to || !ISO_DAY.test(from) || !ISO_DAY.test(to) || from > to) {
    return null;
  }
  return { from, to };
}

/** ช่วงวันของ preset ณ `now` — `custom` คืน null (ช่วงมาจาก URL). */
export function presetRange(
  preset: PeriodPreset,
  now: Date = new Date(),
): DateRange | null {
  // เลื่อนเป็นเวลาไทยแล้วอ่านด้วย getUTC* — ไม่ขึ้นกับเขตเวลาของ server
  const shifted = now.getTime() + BANGKOK_OFFSET_MS;
  const today = shifted - (shifted % DAY_MS);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const weekday = new Date(today).getUTCDay();
  const monday = today - ((weekday + 6) % 7) * DAY_MS;
  const date = new Date(today);
  const monthStart = (offset: number) =>
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);

  switch (preset) {
    case "this_week":
      return { from: iso(monday), to: iso(monday + 6 * DAY_MS) };
    case "next_week":
      return { from: iso(monday + 7 * DAY_MS), to: iso(monday + 13 * DAY_MS) };
    case "last_week":
      return { from: iso(monday - 7 * DAY_MS), to: iso(monday - DAY_MS) };
    case "last30":
      return { from: iso(today - 29 * DAY_MS), to: iso(today) };
    case "this_month":
      return { from: iso(monthStart(0)), to: iso(monthStart(1) - DAY_MS) };
    case "last_month":
      return { from: iso(monthStart(-1)), to: iso(monthStart(0) - DAY_MS) };
    case "custom":
      return null;
  }
}
