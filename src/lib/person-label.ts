/**
 * How a person reads in a picker: name · staff number · username.
 *
 * The staff number is what HR and the requests' own logs use, and it tells two
 * people with the same name apart; it is skipped for accounts that have none.
 */
export function personPickLabel(person: {
  readonly displayName: string;
  readonly username: string;
  readonly employeeId?: string | null;
}): string {
  return [person.displayName, person.employeeId, person.username]
    .filter(Boolean)
    .join(" · ");
}

/** A name with its staff number after it, for rows and cards: `สมชาย ใจดี (EMP-094)`. */
export function nameWithEmployeeId(person: {
  readonly displayName: string;
  readonly employeeId?: string | null;
}): string {
  return person.employeeId
    ? `${person.displayName} (${person.employeeId})`
    : person.displayName;
}
