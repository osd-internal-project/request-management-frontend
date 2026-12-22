"use client";

import { Button, Tag } from "antd";
import { HolderOutlined } from "@ant-design/icons";
import Text from "antd/es/typography/Text";
import { createPortal } from "react-dom";
import type { KeyboardEvent } from "react";
import { FIELD_WIDTHS, type FieldWidth } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { FieldDialog } from "./field-dialog";
import { describeField, rowWidth, type FieldRow } from "./schema-rows";
import { useIndexedEditing } from "./use-indexed-editing";
import { useLayoutDrag } from "./use-layout-drag";

const m = messages.requestTypes;

/** Six columns from `@2xl` of board width; one stacked list under it. */
const BOX_SPAN: Record<FieldWidth, string> = {
  third: "col-span-6 @2xl:col-span-2",
  half: "col-span-6 @2xl:col-span-3",
  full: "col-span-6",
};

/** How much of the glyph's 21px row each width fills. */
const GLYPH_FILL: Record<FieldWidth, number> = { third: 7, half: 10.5, full: 21 };

/**
 * `ฟิลด์ฟอร์ม (form schema)` — the form as a board: each field is a box the
 * size and place it will have on the submit screen. Drag a box to move it,
 * set its width with the buttons inside it or by its right edge, click it to
 * edit the rest in the dialog.
 */
export function FormSchemaEditor({
  rows,
  onChange,
}: {
  readonly rows: FieldRow[];
  readonly onChange: (next: FieldRow[]) => void;
}) {
  const editor = useIndexedEditing(rows, onChange);
  const drag = useLayoutDrag(rows, onChange);

  const setWidth = (row: FieldRow, width: FieldWidth | undefined) =>
    onChange(
      rows.map((entry) => (entry.key === row.key ? { ...entry, width } : entry)),
    );

  function onBoxKey(event: KeyboardEvent, row: FieldRow) {
    if (!event.altKey) return;
    const index = rows.findIndex((entry) => entry.key === row.key);
    const at = FIELD_WIDTHS.indexOf(rowWidth(row));

    if (event.key === "ArrowRight") {
      setWidth(row, FIELD_WIDTHS[Math.min(FIELD_WIDTHS.length - 1, at + 1)]);
    } else if (event.key === "ArrowLeft") {
      setWidth(row, FIELD_WIDTHS[Math.max(0, at - 1)]);
    } else if (event.key === "ArrowUp" && index > 0) {
      onChange(swapped(rows, index, index - 1));
    } else if (event.key === "ArrowDown" && index < rows.length - 1) {
      onChange(swapped(rows, index, index + 1));
    } else {
      return;
    }
    event.preventDefault();
  }

  const ghostRow = drag.move
    ? rows.find((row) => row.key === drag.move?.key)
    : undefined;

  return (
    <div className="@container flex flex-col gap-2">
      <Text strong>{m.fields}</Text>
      <Text type="secondary" className="hidden text-xs @2xl:block">
        {m.layoutHint}
      </Text>
      <Text type="secondary" className="text-xs @2xl:hidden">
        {m.layoutHintNarrow}
      </Text>

      <div className="relative rounded-lg border border-[var(--app-border-soft)] bg-[var(--app-surface-sunken)] p-3">
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-3 hidden grid-cols-6 gap-3 transition-opacity @2xl:grid ${
            drag.busy ? "opacity-100" : "opacity-0"
          }`}
        >
          {FIELD_WIDTHS.flatMap((width) => [`${width}-a`, `${width}-b`]).map(
            (key) => (
              <span
                key={key}
                className="border-x border-dashed border-[var(--app-border)]"
              />
            ),
          )}
        </div>

        <div ref={drag.gridRef} className="relative grid grid-cols-6 gap-3">
          {drag.shown.map((row, index) => {
            const sizing = drag.resize?.key === row.key ? drag.resize : null;
            const width = sizing?.width ?? rowWidth(row);
            const hole = drag.move?.key === row.key;

            return (
              <div
                key={row.key || index}
                data-key={row.key}
                role="group"
                aria-label={row.title || row.key}
                onPointerDown={(event) => {
                  const target = event.target as HTMLElement;
                  if (target.closest("[data-width], [data-edge]")) return;
                  // A finger on the box body has to keep scrolling the page.
                  if (event.pointerType !== "mouse" && !target.closest("[data-grip]"))
                    return;
                  drag.startMove(event, row.key);
                }}
                onKeyDown={(event) => onBoxKey(event, row)}
                className={`${BOX_SPAN[width]} relative flex min-h-[60px] min-w-0 items-center gap-1 rounded-md border py-2 pr-4 pl-0.5 select-none @2xl:cursor-grab ${
                  hole
                    ? "border-dashed border-[var(--app-primary)] bg-[var(--app-primary-soft)] *:invisible"
                    : "border-[var(--app-border)] bg-white hover:border-[#B9C3D3]"
                }`}
              >
                <BoxBody
                  row={row}
                  width={width}
                  onEdit={() => {
                    if (drag.consumeDrag()) return;
                    editor.openAt(rows.findIndex((entry) => entry.key === row.key));
                  }}
                  onWidth={(next) =>
                    setWidth(row, row.width === next ? undefined : next)
                  }
                />

                {sizing && (
                  <span className="absolute -top-3 right-3 rounded bg-[var(--app-primary)] px-2 text-xs leading-5 text-white">
                    {m.fieldWidthLabels[sizing.width]}
                  </span>
                )}
                <button
                  type="button"
                  data-edge
                  tabIndex={-1}
                  aria-label={m.fieldResize(row.title || row.key)}
                  onPointerDown={(event) => drag.startResize(event, row)}
                  className="group/edge absolute inset-y-0 -right-1.5 hidden w-4 cursor-ew-resize touch-none border-0 bg-transparent p-0 @2xl:block pointer-coarse:-right-5 pointer-coarse:w-11"
                >
                  <span
                    className={`absolute inset-y-2.5 left-1.5 w-1 rounded-sm pointer-coarse:left-5 ${
                      sizing
                        ? "bg-[var(--app-primary)]"
                        : "bg-[var(--app-border)] group-hover/edge:bg-[var(--app-primary)]"
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <Button type="link" className="self-start px-0!" onClick={editor.openNew}>
        {m.addField}
      </Button>

      {drag.move &&
        ghostRow &&
        createPortal(
          <div
            ref={drag.ghostRef}
            aria-hidden
            className="pointer-events-none fixed z-[1100] flex items-center gap-1 rounded-md border-2 border-[var(--app-primary)] bg-white py-2 pr-4 pl-0.5 opacity-95"
            style={{
              left: drag.move.rect.left,
              top: drag.move.rect.top,
              width: drag.move.rect.width,
              height: drag.move.rect.height,
            }}
          >
            <BoxBody row={ghostRow} width={rowWidth(ghostRow)} />
          </div>,
          document.body,
        )}

      {/*
        Keyed by which row is open: the draft is seeded at mount, and
        `destroyOnHidden` destroys the Modal body, not this component. Without
        the key, the second field opened would show the first one's values.
      */}
      <FieldDialog
        key={editor.dialogKey}
        open={editor.open}
        row={editor.current}
        onClose={editor.close}
        onSave={editor.save}
        onRemove={editor.remove}
      />
    </div>
  );
}

/** What a box shows; the drag ghost draws the same thing with no handlers. */
function BoxBody({
  row,
  width,
  onEdit,
  onWidth,
}: {
  readonly row: FieldRow;
  readonly width: FieldWidth;
  readonly onEdit?: () => void;
  readonly onWidth?: (width: FieldWidth) => void;
}) {
  const title = row.title || row.key;
  const bound = boundModule(row);

  return (
    <>
      <span
        data-grip
        aria-hidden
        className="hidden h-11 w-7 shrink-0 touch-none place-items-center text-[var(--app-text-muted)] @2xl:grid pointer-coarse:w-11"
      >
        <HolderOutlined />
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-1 pl-2.5 @2xl:pl-0">
        <span className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            aria-label={m.fieldEdit(title)}
            className="min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-left font-semibold"
          >
            {title}
          </button>
          {row.required && (
            <Tag color="red" className="m-0!">
              {m.fieldRequired}
            </Tag>
          )}
          {row.sensitive && (
            <Tag color="blue" className="m-0!">
              {m.fieldRestricted}
            </Tag>
          )}
          {bound && (
            <Tag color="purple" className="m-0!">
              {m.fieldBound(bound)}
            </Tag>
          )}
        </span>

        <span className="flex min-w-0 items-center gap-2">
          <Text type="secondary" className="min-w-0 flex-1 truncate text-xs">
            {describeField(row)}
            {!row.width && ` · ${m.fieldWidthAuto}`}
          </Text>
          <span
            role="group"
            aria-label={m.fieldWidthGroup(title)}
            className="inline-flex shrink-0 overflow-hidden rounded border border-[var(--app-border)] bg-white"
          >
            {FIELD_WIDTHS.map((option) => {
              const pressed = row.width === option;
              const automatic = !row.width && width === option;

              return (
                <button
                  key={option}
                  type="button"
                  data-width={option}
                  title={m.fieldWidthLabels[option]}
                  aria-label={m.fieldWidthLabels[option]}
                  aria-pressed={pressed}
                  onClick={() => onWidth?.(option)}
                  className={`grid h-6 w-[30px] cursor-pointer place-items-center border-0 border-r border-[var(--app-border)] p-0 last:border-r-0 pointer-coarse:size-11 ${
                    pressed
                      ? "bg-[var(--app-primary-soft)] text-[var(--app-primary)]"
                      : automatic
                        ? "bg-transparent text-[var(--app-primary)]"
                        : "bg-transparent text-[var(--app-text-muted)] hover:text-[var(--app-text)]"
                  }`}
                >
                  <svg viewBox="0 0 22 12" width="20" height="10" aria-hidden>
                    <rect
                      x=".5"
                      y=".5"
                      width="21"
                      height="11"
                      rx="2"
                      fill="none"
                      stroke="currentColor"
                      opacity=".45"
                    />
                    <rect
                      x=".5"
                      y=".5"
                      width={GLYPH_FILL[option]}
                      height="11"
                      rx="2"
                      fill="currentColor"
                    />
                  </svg>
                </button>
              );
            })}
          </span>
        </span>
      </span>
    </>
  );
}

function swapped(rows: readonly FieldRow[], from: number, to: number): FieldRow[] {
  const next = [...rows];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** The module that reads this field (or one of its columns) through `x-bind`, by its display name. */
function boundModule(row: FieldRow): string | null {
  const binds = [row.extra["x-bind"], ...(row.columns ?? []).map((column) => column.extra["x-bind"])];
  const target = binds.find(Boolean)?.split(".")[0];
  return target ? (m.bindModules[target] ?? target) : null;
}
