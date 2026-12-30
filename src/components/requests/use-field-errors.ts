"use client";

import { useEffect, useState } from "react";
import { App } from "antd";
import {
  errorsFor,
  NO_ERRORS,
  problemsOf,
  toastOf,
  withoutField,
  type Failure,
  type FieldErrors,
  type FieldProblem,
} from "./field-errors";

/** Long enough to read when nothing on the screen repeats it. */
const TOAST_SECONDS = { shown: 5, only: 8 } as const;

/**
 * A refusal said twice: once as a message, once at each field it is about, with
 * the first of them brought into view (29 ธ.ค. 2569). The second value is the `ref`
 * of the element that holds the fields.
 */
export function useFieldErrors(isShown: (key: string) => boolean) {
  const { message } = App.useApp();
  // State, not a ref: a dialog is refused into before its fields are on the page.
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [errors, setErrors] = useState<FieldErrors>(NO_ERRORS);
  /** Counts refusals, so the same field refused twice is brought into view twice. */
  const [refusals, setRefusals] = useState(0);

  useEffect(() => {
    if (!refusals) return;
    const field = root?.querySelector<HTMLElement>("[data-field-error]");
    if (!field) return;
    field.scrollIntoView({ block: "center", behavior: "smooth" });
    field
      .querySelector<HTMLElement>("input:not([type=file]), textarea, button")
      ?.focus({ preventScroll: true });
  }, [refusals, root]);

  /** Marks the fields that are here; returns which. */
  function mark(problems: readonly FieldProblem[]): FieldErrors {
    const next = errorsFor(problems, isShown);
    setErrors(next);
    if (Object.keys(next).length) setRefusals((count) => count + 1);
    return next;
  }

  /** `extra`: what this screen can see is wrong and the server did not get to. */
  function show(result: Failure, extra: readonly FieldProblem[] = []) {
    const answered = problemsOf(result);
    const problems = [
      ...answered,
      ...extra.filter((own) => !answered.some((one) => one.key === own.key)),
    ];
    const marked = mark(problems);
    void message.error({
      content: toastOf(result, problems, (key) => key in marked),
      duration: Object.keys(marked).length
        ? TOAST_SECONDS.shown
        : TOAST_SECONDS.only,
    });
  }

  const problems = {
    errors,
    mark,
    show,
    clear: () => setErrors(NO_ERRORS),
    /** On change: the field is being corrected. */
    clearField: (field: string) =>
      setErrors((current) => withoutField(current, field)),
  };
  return [problems, setRoot] as const;
}
