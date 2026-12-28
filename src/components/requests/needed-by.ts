import { failureText } from "@/lib/api/client";
import type { FormSchema, FormSchemaProperty, RequestType } from "@/lib/api/types";
import { messages } from "@/lib/messages";

/**
 * วันที่ต้องการ (28 ธ.ค. 2569) — one date column for every request. Types used to
 * ask for it in their own form under one of these names; the forms still declare
 * them for callers of the API, and no screen draws them any more.
 */
const FORM_NAMES = ["needed_by_date", "needed_by"] as const;

/** The end of the workday a date falls due at, and of the day for a 24x7 type. */
const WORKDAY_END = "17:30";
const DAY_END = "23:59";

/** A form's fields or answers without the two names the date used to live under. */
export function withoutNeededBy<T>(record: Record<string, T>): Record<string, T> {
  return Object.fromEntries(
    Object.entries(record).filter(
      ([name]) => !(FORM_NAMES as readonly string[]).includes(name),
    ),
  );
}

/** The date as `YYYY-MM-DD`; a request not backfilled yet still has it in its form. */
export function neededByOf(request: {
  neededByDate?: string | null;
  formData?: Record<string, unknown>;
}): string | null {
  return (
    [request.neededByDate, ...FORM_NAMES.map((name) => request.formData?.[name])]
      .map((value) =>
        typeof value === "string"
          ? /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0]
          : undefined,
      )
      .find((value) => value !== undefined) ?? null
  );
}

/** `15/01/2570` for a `YYYY-MM-DD` day: read at UTC midnight so no zone shifts it. */
export function dayText(day: string): string {
  return new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString("th-TH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}

const bindOf = (property: FormSchemaProperty) => property["x-bind"] ?? "";

/** Only a form whose disbursement reads the date and requires it (FI05). */
export function isNeededByRequired(schema: FormSchema | null | undefined): boolean {
  return (schema?.required ?? []).some(
    (name) =>
      bindOf(schema?.properties?.[name] ?? {}) === "disbursement.needed_by",
  );
}

/** Cases answer to their severity and disbursements (FI05, FI06) to their type: the date is only kept. */
export function isSlaByNeededDate(
  type: Pick<RequestType, "severityTargets" | "formSchema">,
): boolean {
  return (
    !type.severityTargets &&
    !Object.values(type.formSchema?.properties ?? {}).some((property) =>
      [property, ...Object.values(property.items?.properties ?? {})].some(
        (field) => bindOf(field).startsWith("disbursement."),
      ),
    )
  );
}

/** When a request wanted on `day` falls due. */
export function neededByDueText(
  day: string,
  coverage: RequestType["slaCoverage"],
): string {
  return `${dayText(day)} ${coverage === "H24X7" ? DAY_END : WORKDAY_END}`;
}

/** A refusal split into what belongs under the date field and what does not. */
export function splitNeededByFailure(result: {
  code?: string;
  message?: string;
  details?: readonly { field: string; reason: string }[];
}): { readonly neededBy: string | null; readonly rest: string | null } {
  const details = result.details ?? [];
  const mine = details.find((detail) => detail.field === "needed_by_date");
  if (!mine) return { neededBy: null, rest: failureText(result) };

  const others = details.filter((detail) => detail !== mine);
  const m = messages.requestForm;

  return {
    neededBy:
      result.code === "REQ_FIELD_MISSING"
        ? m.neededByRequired
        : mine.reason === "past"
          ? m.neededByPast
          : mine.reason === "locked_after_submit"
            ? m.neededByLocked
            : mine.reason,
    rest: others.length ? failureText({ ...result, details: others }) : null,
  };
}
