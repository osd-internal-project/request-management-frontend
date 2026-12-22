/** ตัวช่วยแสดงผลของแดชบอร์ดงานขายบน Lead — ฝั่ง client, ไม่แตะ `src/lib/api`. */

export const count = (value: number) => value.toLocaleString("th-TH");

export const baht = (value: number) =>
  value.toLocaleString("th-TH", { maximumFractionDigits: 0 });

const DATE = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
  year: "2-digit",
});
const DATE_TIME = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const SHORT = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
});

export const formatDate = (iso: string | null) =>
  iso ? DATE.format(new Date(iso)) : "—";

export const formatDateTime = (iso: string | null) =>
  iso ? DATE_TIME.format(new Date(iso)) : "—";

/** `YYYY-MM-DD` → "14 ธ.ค." โดยไม่เลื่อนวันตามเขตเวลา. */
export const formatDay = (day: string) =>
  SHORT.format(new Date(`${day}T12:00:00+07:00`));
