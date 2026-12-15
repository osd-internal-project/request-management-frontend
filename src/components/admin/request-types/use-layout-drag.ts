import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { FieldWidth } from "@/lib/api/types";
import { rowWidth, type FieldRow } from "./schema-rows";

/** The board's gap in px (`gap-3`); a column's pitch is its width plus this. */
const GAP = 12;
/** Under this board width the boxes stack and nothing is dragged (`@2xl`). */
const STACKED_BELOW = 672;
/** Pointer travel before a press on a box becomes a drag instead of a click. */
const DRAG_THRESHOLD = 4;
/** Pause after a reorder, so boxes sliding under the pointer cannot swap straight back. */
const SETTLE_MS = 150;

interface Move {
  readonly key: string;
  /** Where the box sat when the drag began; the ghost starts here. */
  readonly rect: DOMRect;
  readonly order: readonly string[];
}

interface Resize {
  readonly key: string;
  readonly width: FieldWidth;
}

/**
 * Dragging a field box to a new place, and dragging its right edge to a new width.
 *
 * Listens on `window` rather than capturing the pointer on the box: the box is
 * moved in the DOM as the order changes, and a browser releases capture from a
 * node the moment it is moved — the drag then dies after its first step.
 */
export function useLayoutDrag(
  rows: readonly FieldRow[],
  onChange: (next: FieldRow[]) => void,
) {
  const gridRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const flipFrom = useRef<Map<string, DOMRect> | null>(null);
  const dragged = useRef(false);
  const [move, setMove] = useState<Move | null>(null);
  const [resize, setResize] = useState<Resize | null>(null);

  // Boxes pushed aside by a reorder glide from where they were.
  useLayoutEffect(() => {
    const from = flipFrom.current;
    flipFrom.current = null;
    if (!from || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    for (const node of boxes(gridRef.current)) {
      const before = from.get(node.dataset.key ?? "");
      if (!before || node.dataset.key === move?.key) continue;
      const after = node.getBoundingClientRect();
      if (before.left === after.left && before.top === after.top) continue;
      node.animate(
        [
          {
            transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)`,
          },
          { transform: "none" },
        ],
        { duration: 140, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
      );
    }
  }, [move]);

  function track(onMove: (event: PointerEvent) => void, onEnd: () => void) {
    const { userSelect, cursor } = document.body.style;
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      document.body.style.userSelect = userSelect;
      document.body.style.cursor = cursor;
      onEnd();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function startMove(event: ReactPointerEvent<HTMLElement>, key: string) {
    const grid = gridRef.current;
    if (!grid || grid.clientWidth < STACKED_BELOW) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const box = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    let order = rows.map((row) => row.key);
    let active = false;
    let settleUntil = 0;
    dragged.current = false;

    track(
      (pointer) => {
        const dx = pointer.clientX - startX;
        const dy = pointer.clientY - startY;

        if (!active) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
          active = true;
          dragged.current = true;
          document.body.style.userSelect = "none";
          document.body.style.cursor = "grabbing";
          setMove({ key, rect: box.getBoundingClientRect(), order });
        }

        if (ghostRef.current) {
          ghostRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
        }
        if (performance.now() < settleUntil) return;

        const next = orderWith(grid, order, key, pointer);
        if (next.every((entry, index) => entry === order[index])) return;

        flipFrom.current = new Map(
          boxes(grid).map((node) => [
            node.dataset.key ?? "",
            node.getBoundingClientRect(),
          ]),
        );
        order = next;
        settleUntil = performance.now() + SETTLE_MS;
        setMove((current) => (current ? { ...current, order } : current));
      },
      () => {
        if (!active) return;
        setMove(null);
        const byKey = new Map(rows.map((row) => [row.key, row]));
        onChange(order.flatMap((entry) => byKey.get(entry) ?? []));
      },
    );
  }

  function startResize(event: ReactPointerEvent<HTMLElement>, row: FieldRow) {
    const grid = gridRef.current;
    const box = event.currentTarget.closest<HTMLElement>("[data-key]");
    if (!grid || !box) return;
    event.preventDefault();
    event.stopPropagation();

    let width = rowWidth(row);
    dragged.current = true;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "ew-resize";
    setResize({ key: row.key, width });

    track(
      (pointer) => {
        const pitch = (grid.clientWidth + GAP) / 6;
        const columns =
          (pointer.clientX - box.getBoundingClientRect().left + GAP) / pitch;
        const next: FieldWidth =
          columns < 2.5 ? "third" : columns < 4.5 ? "half" : "full";
        if (next === width) return;
        width = next;
        setResize({ key: row.key, width });
      },
      () => {
        setResize(null);
        onChange(
          rows.map((entry) =>
            entry.key === row.key ? { ...entry, width } : entry,
          ),
        );
      },
    );
  }

  const byKey = new Map(rows.map((row) => [row.key, row]));

  return {
    gridRef,
    ghostRef,
    move,
    resize,
    busy: move !== null || resize !== null,
    /** The rows in the order to draw right now: the live preview while dragging. */
    shown: move ? move.order.flatMap((key) => byKey.get(key) ?? []) : rows,
    startMove,
    startResize,
    /** True once, for the click that ends a drag — a drag is not a click on the box. */
    consumeDrag() {
      const was = dragged.current;
      dragged.current = false;
      return was;
    },
  };
}

function boxes(grid: HTMLElement | null): HTMLElement[] {
  return grid ? [...grid.querySelectorAll<HTMLElement>(":scope > [data-key]")] : [];
}

/**
 * `order` with `key` moved to where the pointer is.
 *
 * It goes after the last box the pointer has passed in reading order: any box
 * on a row above, or on the pointer's row once past its middle. A box filling
 * its whole row is judged by its vertical middle instead, since "left or right
 * of it" means nothing there. Gaps between boxes need no special case.
 */
function orderWith(
  grid: HTMLElement,
  order: readonly string[],
  key: string,
  pointer: PointerEvent,
): string[] {
  let anchor: string | null = null;

  for (const node of boxes(grid)) {
    if (node.dataset.key === key) continue;
    const rect = node.getBoundingClientRect();
    const wholeRow = rect.width > grid.clientWidth - 2;
    const passed = wholeRow
      ? pointer.clientY > rect.top + rect.height / 2
      : pointer.clientY > rect.bottom ||
        (pointer.clientY >= rect.top &&
          pointer.clientX > rect.left + rect.width / 2);
    if (passed) anchor = node.dataset.key ?? null;
  }

  const rest = order.filter((entry) => entry !== key);
  const at = anchor === null ? 0 : rest.indexOf(anchor) + 1;
  return [...rest.slice(0, at), key, ...rest.slice(at)];
}
