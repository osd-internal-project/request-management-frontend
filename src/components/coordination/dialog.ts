/** A click beside the dialog, or Esc, must not throw away what was typed. */
export const STAYS_OPEN = {
  mask: { closable: false },
  keyboard: false,
} as const;
