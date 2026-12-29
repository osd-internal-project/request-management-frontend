import type {
  CoordinationOption,
  CoordinationSettings,
  Coverage,
  TicketJobType,
  TicketSymptomGroup,
  TicketTeam,
  TicketWorkType,
} from "@/lib/api/coordination/types";

/** The lists, in the order they are shown. */
export const SETTING_LISTS = [
  "call_log_type",
  "channel",
  "job_types",
  "work_types",
  "symptoms",
  "priority",
  "sub_status",
  "cause",
  "solution_type",
  "work_log_type",
  "teams",
] as const;

export type SettingList = (typeof SETTING_LISTS)[number];

export function toSettingList(value: string | undefined): SettingList {
  return SETTING_LISTS.find((list) => list === value) ?? "call_log_type";
}

/** A row of whichever list is open. The tag says what `data` holds. */
export type SettingRow =
  | { list: "option"; key: string; name: string; active: boolean; data: CoordinationOption }
  | { list: "job"; key: string; name: string; active: boolean; data: TicketJobType }
  | { list: "work"; key: string; name: string; active: boolean; data: TicketWorkType }
  | { list: "symptom"; key: string; name: string; active: boolean; data: TicketSymptomGroup }
  | { list: "team"; key: string; name: string; active: true; data: TicketTeam };

/** Categories and groups are the choices for หมวด, not rows of their own. */
export const PRODUCT_LEVEL = 3;

export function rowsOf(
  list: SettingList,
  settings: CoordinationSettings,
): SettingRow[] {
  switch (list) {
    case "job_types":
      return settings.jobTypes.map((data) => ({
        list: "job",
        key: data.id,
        name: data.name,
        active: data.active,
        data,
      }));
    case "work_types":
      return settings.workTypes
        .filter((data) => data.level === PRODUCT_LEVEL)
        .map((data) => ({
          list: "work",
          key: data.id,
          name: data.name,
          active: data.active,
          data,
        }));
    case "symptoms":
      return settings.symptoms.map((data) => ({
        list: "symptom",
        key: data.ids[0],
        name: data.name,
        active: data.active,
        data,
      }));
    case "teams":
      return settings.teams.map((data) => ({
        list: "team",
        key: data.id,
        name: data.name,
        active: true,
        data,
      }));
    default:
      return settings.options[list].map((data) => ({
        list: "option",
        key: data.id,
        name: data.name,
        active: data.active,
        data,
      }));
  }
}

/** Everyone who can take this team's Tickets, counted once. */
export function peopleIn(team: TicketTeam): number {
  return new Set(
    [team.head, ...team.members, ...team.extraMembers].flatMap((person) =>
      person ? [person.id] : [],
    ),
  ).size;
}

/** "หมวด / กลุ่ม" of a category or group; the same name twice is said once. */
export function categoryPath(
  id: string | null,
  workTypes: readonly TicketWorkType[],
): string {
  const names: string[] = [];
  let row = workTypes.find((each) => each.id === id);
  while (row) {
    if (names[0] !== row.name) names.unshift(row.name);
    const { parentId } = row;
    row = workTypes.find((each) => each.id === parentId);
  }
  return names.join(" / ");
}

const HOURS_PER_WORKING_DAY = 8;

/** Stored in hours; working time is read and typed in days. */
export function toAmount(hours: number, coverage: Coverage): number {
  return coverage === "8" ? hours / HOURS_PER_WORKING_DAY : hours;
}

export function toHours(amount: number, coverage: Coverage): number {
  return coverage === "8" ? amount * HOURS_PER_WORKING_DAY : amount;
}
