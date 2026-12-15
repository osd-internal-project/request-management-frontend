import type { FieldWidth } from "@/lib/api/types";

/**
 * The 6-column grid every schema-driven form and answer list sits in.
 *
 * It is its own container, so a field's width follows the card it is in rather
 * than the viewport: the same fields render in the submit card, the detail card
 * and the edit modal, which are three different widths on one screen size.
 */
export const FIELD_GRID = "@container grid grid-cols-6 gap-x-6 gap-y-4";

/** Under 28rem of card everything stacks; a third only fits from 56rem. */
export const FIELD_SPAN: Record<FieldWidth, string> = {
  third: "col-span-6 @md:col-span-3 @4xl:col-span-2",
  half: "col-span-6 @md:col-span-3",
  full: "col-span-6",
};
