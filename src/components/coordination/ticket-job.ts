import type {
  CoordinationOptions,
  RequestType,
  SymptomOption,
} from "@/lib/api/call-logs/types";
import type { TicketDetail } from "@/lib/api/tickets/types";

/**
 * งานประเภทไหน, on one field: `<request type>|<job type id>`. The five kinds of
 * Repair differ only in their hours, which come from the symptom, so they are
 * one choice here: `Incident|repair`.
 */
export const REPAIR = "Incident|repair";
/** No symptom on the list fits; the hours are then picked by hand. */
export const OTHER_SYMPTOM = "other";

export const REQUEST_TYPES: readonly RequestType[] = [
  "Service",
  "Incident",
  "Preventive Maintenance",
  "Internal Job",
];

export interface JobValues {
  job_key?: string;
  job_work_type_id?: string;
  /** A symptom's name, or {@link OTHER_SYMPTOM}. */
  job_symptom?: string;
  /** Which of the symptom's levels: its row id. */
  job_level?: string;
  /** Repair hours picked by hand: a job type id. */
  job_time?: string;
  job_priority_id?: string;
}

/** What the backend is told; it works out the priority and hours itself. */
export interface JobBody {
  request_type: RequestType;
  work_type_id: string;
  job_type_id?: string;
  symptom_id?: string;
  priority_id?: string;
}

const requestTypeOf = (key: string) => key.split("|")[0] as RequestType;

/** The symptoms (งานซ่อม) or sub-jobs of a product, each with its levels. */
export function symptomsFor(
  options: CoordinationOptions,
  key: string | undefined,
  workTypeId: string | undefined,
): Map<string, SymptomOption[]> {
  const found = new Map<string, SymptomOption[]>();
  if (!key || !workTypeId) return found;
  const requestType = requestTypeOf(key);
  for (const symptom of options.symptoms) {
    if (symptom.workTypeId !== workTypeId) continue;
    const fits =
      symptom.requestType === requestType ||
      (symptom.requestType === null && requestType !== "Incident");
    if (!fits) continue;
    found.set(symptom.name, [...(found.get(symptom.name) ?? []), symptom]);
  }
  return found;
}

export type JobProblem =
  | "job_key"
  | "job_work_type_id"
  | "job_symptom"
  | "job_level"
  | "job_time"
  | "job_priority_id";

/** The request body, or the first thing still to be picked. */
export function readJob(
  options: CoordinationOptions,
  values: JobValues,
): { body: JobBody } | { missing: JobProblem } {
  const { job_key: key, job_work_type_id: workTypeId } = values;
  if (!key) return { missing: "job_key" };
  if (!workTypeId) return { missing: "job_work_type_id" };
  const base = { request_type: requestTypeOf(key), work_type_id: workTypeId };
  const symptoms = symptomsFor(options, key, workTypeId);
  const levels = symptoms.get(values.job_symptom ?? "") ?? [];

  if (key !== REPAIR) {
    const jobTypeId = key.split("|")[1];
    const job = options.jobTypes.find((each) => each.id === jobTypeId);
    if (levels.length > 1 && !values.job_level) return { missing: "job_level" };
    const symptomId = values.job_level ?? levels[0]?.id;
    if (!symptomId && (job?.priorityIds.length ?? 0) > 1) {
      if (!values.job_priority_id) return { missing: "job_priority_id" };
      return {
        body: {
          ...base,
          job_type_id: jobTypeId,
          priority_id: values.job_priority_id,
        },
      };
    }
    return {
      body: { ...base, job_type_id: jobTypeId, symptom_id: symptomId },
    };
  }

  if (levels.length === 1)
    return { body: { ...base, symptom_id: levels[0].id } };
  if (levels.length > 1)
    return values.job_level
      ? { body: { ...base, symptom_id: values.job_level } }
      : { missing: "job_level" };
  if (symptoms.size && values.job_symptom !== OTHER_SYMPTOM)
    return { missing: "job_symptom" };
  if (!values.job_time) return { missing: "job_time" };
  if (!values.job_priority_id) return { missing: "job_priority_id" };
  return {
    body: {
      ...base,
      job_type_id: values.job_time,
      priority_id: values.job_priority_id,
    },
  };
}

/** The same fields, as a saved Ticket holds them. */
export function jobValuesOf(
  options: CoordinationOptions,
  ticket: TicketDetail,
): JobValues {
  const repair = ticket.requestType === "Incident";
  const key = repair ? REPAIR : `${ticket.requestType}|${ticket.jobType.id}`;
  const symptoms = symptomsFor(options, key, ticket.workType.id);
  return {
    job_key: key,
    job_work_type_id: ticket.workType.id,
    job_symptom:
      ticket.symptom?.name ??
      (repair && symptoms.size ? OTHER_SYMPTOM : undefined),
    job_level: ticket.symptom?.id,
    job_time: repair && !ticket.symptom ? ticket.jobType.id : undefined,
    job_priority_id: ticket.symptom ? undefined : ticket.priority.id,
  };
}

/**
 * The options, with what this Ticket already holds although the settings page
 * has since switched it off: an old Ticket stays editable.
 */
export function withTicketChoices(
  options: CoordinationOptions,
  ticket: TicketDetail,
): CoordinationOptions {
  const { jobType, workType, symptom, priority, sla } = ticket;
  const add = <T extends { id: string }>(list: T[], item: T | null) =>
    !item || list.some((each) => each.id === item.id) ? list : [...list, item];
  return {
    ...options,
    workTypes: add(options.workTypes, { ...workType, path: "" }),
    priorities: add(options.priorities, priority),
    jobTypes: add(options.jobTypes, {
      ...jobType,
      requestTypes: [ticket.requestType],
      priorityIds: [priority.id],
    }),
    symptoms: add(
      options.symptoms,
      symptom && {
        ...symptom,
        workTypeId: workType.id,
        requestType: ticket.requestType,
        priorityId: priority.id,
        hours: sla?.hours ?? 0,
        coverage: sla?.coverage ?? "24",
      },
    ),
  };
}
