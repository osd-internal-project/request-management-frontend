import { apiGet, type ApiResult } from "../core";
import type {
  CoordinationOption,
  CoordinationSettings,
  OptionKind,
  TicketJobType,
  TicketSymptomGroup,
  TicketTeam,
  TicketWorkType,
} from "./types";

export type * from "./types";

const BASE = "/admin/coordination";

/**
 * Every list the settings screen edits. All or nothing: the lists name each
 * other (a symptom's products, a job type's priorities), so one missing list
 * would show rows with holes in them.
 */
export async function getCoordinationSettings(): Promise<
  ApiResult<CoordinationSettings>
> {
  const kinds: OptionKind[] = [
    "call_log_type",
    "channel",
    "sub_status",
    "cause",
    "solution_type",
    "priority",
    "work_log_type",
  ];
  const [jobTypes, workTypes, symptoms, teams, ...options] = await Promise.all([
    apiGet<TicketJobType[]>(`${BASE}/job-types`),
    apiGet<TicketWorkType[]>(`${BASE}/work-types`),
    apiGet<TicketSymptomGroup[]>(`${BASE}/symptoms`),
    apiGet<TicketTeam[]>(`${BASE}/teams`),
    ...kinds.map((kind) =>
      apiGet<CoordinationOption[]>(`${BASE}/options?kind=${kind}`),
    ),
  ]);

  if (!jobTypes.ok) return jobTypes;
  if (!workTypes.ok) return workTypes;
  if (!symptoms.ok) return symptoms;
  if (!teams.ok) return teams;

  const byKind = {} as CoordinationSettings["options"];
  for (const [index, result] of options.entries()) {
    if (!result.ok) return result;
    byKind[kinds[index]] = result.data;
  }
  return {
    ok: true,
    data: {
      options: byKind,
      jobTypes: jobTypes.data,
      workTypes: workTypes.data,
      symptoms: symptoms.data,
      teams: teams.data,
    },
  };
}
