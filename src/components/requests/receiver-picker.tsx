"use client";

import { useMemo } from "react";
import type { OrgUnitShape } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { buildUnitTree, subtreeIds } from "@/lib/org/org-tree";
import { SearchSelect, SearchTreeSelect } from "@/components/ui/search-select";
import { NO_ERRORS, type FieldErrors } from "./field-errors";
import { FieldError } from "./request-form";

/** A person as a picker needs them: where they sit decides which team lists them. */
export interface PickablePerson {
  readonly id: string;
  readonly label: string;
  readonly orgUnitId: string | null;
}

export interface ReceiverChoice {
  readonly teamId?: string;
  readonly personId?: string;
}

/**
 * ทีมผู้รับ then a person in it — the same two fields, in the same order, as the
 * new-request form, so handing work on reads like sending it the first time
 * (23 ธ.ค. 2569). The team narrows the list and is never a fence: the whole
 * chart is offered, and clearing it lists everybody in the company.
 */
export function ReceiverPicker({
  units,
  people,
  value,
  onChange,
  exclude = [],
  personRequired,
  errors = NO_ERRORS,
}: {
  readonly units: readonly OrgUnitShape[];
  readonly people: readonly PickablePerson[];
  readonly value: ReceiverChoice;
  readonly onChange: (next: ReceiverChoice) => void;
  /** People the server would refuse, e.g. whoever holds the work already. */
  readonly exclude?: readonly (string | null | undefined)[];
  /** false = a team alone is enough, and the request waits in its queue. */
  readonly personRequired: boolean;
  /** Named as the backend names them; whoever is chosen is receiver or assignee. */
  readonly errors?: FieldErrors;
}) {
  const m = messages.requestForm;
  const tree = useMemo(
    () => buildUnitTree(units, { disabled: (unit) => !unit.active }),
    [units],
  );
  const { teamId, personId } = value;
  const teamError = errors.receiver_org_unit_id;
  const personError = errors.receiver_user_id ?? errors.assignee_user_id;
  const candidates = useMemo(() => {
    const branch = teamId ? subtreeIds([...units], teamId) : null;
    return people.filter(
      (person) =>
        !exclude.includes(person.id) &&
        (!branch || (person.orgUnitId !== null && branch.has(person.orgUnitId))),
    );
  }, [units, people, teamId, exclude]);

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray-600">{m.receiverTeam}</span>
        <SearchTreeSelect
          className="w-full"
          allowClear
          treeDefaultExpandAll
          value={teamId}
          status={teamError ? "error" : undefined}
          // The person already chosen may not be in the new team.
          onChange={(next?: string) => onChange({ teamId: next })}
          placeholder={m.receiverTeamPlaceholder}
          treeData={tree}
        />
        <FieldError text={teamError} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm text-gray-600">{m.receiver}</span>
        <SearchSelect
          className="w-full"
          allowClear
          value={personId}
          status={personError ? "error" : undefined}
          onChange={(next?: string) => onChange({ teamId, personId: next })}
          placeholder={messages.requestDetail.assignPlaceholder}
          options={candidates.map((person) => ({
            value: person.id,
            label: person.label,
          }))}
        />
        <FieldError text={personError} />
        {teamId && !candidates.length ? (
          <span className="text-xs text-gray-500">{m.receiverTeamEmpty}</span>
        ) : !personRequired && teamId && !personId ? (
          <span className="text-xs text-gray-500">{m.receiverOptionalHint}</span>
        ) : null}
      </label>
    </div>
  );
}
