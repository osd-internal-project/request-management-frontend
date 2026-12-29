import { messages } from "@/lib/messages";

/** A refused call, as every `ClientResult` failure carries it. */
export interface Failure {
  readonly code?: string;
  readonly message?: string;
  readonly details?: readonly { field: string; reason: string }[];
}

/** One thing to correct: where it is, what stands under it, and how a toast says it alone. */
export interface FieldProblem {
  /** `payee`, `lines[0].amount`, `needed_by_date`; a document is `docKey(name)`. */
  readonly key: string;
  readonly text: string;
  readonly sentence: string;
}

/** Problem key → what stands under that field. */
export type FieldErrors = Readonly<Record<string, string>>;

export const NO_ERRORS: FieldErrors = {};

/** The backend files every missing document under `attachments`, told apart by its name. */
export const docKey = (name: string) => `attachments:${name}`;

/** The top-level field a key belongs to: a table's cells are cleared with the table. */
export const fieldOf = (key: string) => key.split("[")[0];

const MISSING_CODES = ["REQ_FIELD_MISSING", "REQ_DOC_MISSING"];
const CELL = /\[(\d+)\]/;
/** A reason written for a person; the rest are codes and ids that must not reach one. */
const SPOKEN = /[\u0E00-\u0E7F]/;

/**
 * What to correct, read off the `{ code, message, details }` envelope: the title
 * of what is blank, `title: rule` for an answer that is not allowed
 * (`submit-rules.ts`), or a code the sentence in `message` already explains.
 */
export function problemsOf(result: Failure): FieldProblem[] {
  const m = messages.fieldErrors;
  const message = result.message ?? messages.common.loadError;

  return (result.details ?? []).map(({ field, reason }) => {
    if (field === "attachments") {
      return { key: docKey(reason), text: m.attach(reason), sentence: m.attach(reason) };
    }
    if (field === "needed_by_date") {
      const text = neededByText(result.code, reason) ?? message;
      return { key: field, text, sentence: text };
    }

    const rule = reason.indexOf(": ");
    const [text, sentence] = !MISSING_CODES.includes(result.code ?? "")
      ? SPOKEN.test(reason)
        ? [reason, reason]
        : [message, message]
      : rule > 0
        ? [reason.slice(rule + 2), reason]
        : m.isTableRule(reason)
          ? [reason, reason]
          : [m.fill(reason), m.fill(reason)];
    const row = CELL.exec(field);
    return {
      key: field,
      text,
      sentence: row ? m.row(Number(row[1]) + 1, sentence) : sentence,
    };
  });
}

function neededByText(code: string | undefined, reason: string): string | null {
  const m = messages.requestForm;
  if (code === "REQ_FIELD_MISSING") return m.neededByRequired;
  if (reason === "past") return m.neededByPast;
  if (reason === "locked_after_submit") return m.neededByLocked;
  return SPOKEN.test(reason) ? reason : null;
}

/**
 * The one sentence that says it: the problem itself when there is one, else how
 * many — naming those whose field is not on this screen.
 */
export function toastOf(
  result: Failure,
  problems: readonly FieldProblem[],
  isShown: (key: string) => boolean,
): string {
  const m = messages.fieldErrors;
  const message = result.message ?? messages.common.loadError;
  const sentences = [...new Set(problems.map((problem) => problem.sentence))];
  if (!sentences.length) return message;
  if (sentences.length === 1) return sentences[0];

  const elsewhere = problems
    .filter((problem) => !isShown(problem.key))
    .map((problem) => problem.sentence);
  return m.several(message, problems.length, [...new Set(elsewhere)].join(", "));
}

/** The problems whose field is here, as the fields read them. */
export function errorsFor(
  problems: readonly FieldProblem[],
  isShown: (key: string) => boolean,
): FieldErrors {
  return Object.fromEntries(
    problems
      .filter((problem) => isShown(problem.key))
      .map((problem) => [problem.key, problem.text]),
  );
}

/** Whatever was wrong with `field` is being corrected. */
export function withoutField(errors: FieldErrors, field: string): FieldErrors {
  const left = Object.entries(errors).filter(([key]) => fieldOf(key) !== field);
  return left.length === Object.keys(errors).length
    ? errors
    : Object.fromEntries(left);
}
