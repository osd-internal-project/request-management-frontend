"use client";

import { CheckOutlined, WarningOutlined } from "@ant-design/icons";
import { Checkbox, Tooltip } from "antd";
import Text from "antd/es/typography/Text";
import { CUSTOMER_TABS, pairHeld } from "@/lib/customer-tabs";
import { messages, thaiForPermission } from "@/lib/messages";
import { MATRIX_ACTIONS, matrixRows } from "./permission-matrix";

interface Props {
  readonly codes: readonly string[];
  readonly checked: readonly string[];
  /** a box that would break §5.4 for this role — locked unless already ticked */
  readonly isForbidden: (code: string) => boolean;
  readonly onToggle: (code: string, on: boolean) => void;
}

const GRID = "grid grid-cols-[minmax(0,1fr)_repeat(3,4.5rem)] items-center gap-x-2";

/** One module's permissions as rows of sub-modules × read / company-wide / manage. */
export function RolePermissionMatrix({ codes, checked, isForbidden, onToggle }: Props) {
  // แท็บหน้าลูกค้าไม่ใช่แถวของตัวเอง — วางเป็นปุ่มใต้แถว "ลูกค้า" ที่มันสังกัด
  const tabCodes = codes.filter((code) => code.startsWith("c360."));
  const rows = matrixRows(codes.filter((code) => !code.startsWith("c360.")));
  const { actions, rows: rowLabels, noCell } = messages.roleAdmin.matrix;

  function box(code: string, label: string) {
    const forbidden = isForbidden(code);
    const on = checked.includes(code);
    // ล็อกเฉพาะช่องที่ยังไม่ติ๊ก — ช่องที่ติ๊กค้างอยู่ต้องเอาออกได้ ไม่อย่างนั้นแก้ role ให้ถูกไม่ได้
    const locked = forbidden && !on;
    const conflicting = forbidden && on;

    return (
      <Tooltip
        key={code}
        title={
          <>
            <code className="text-xs">{code}</code>
            <div>{thaiForPermission(code)}</div>
            {forbidden && <div>{messages.roleAdmin.adminLockedHint}</div>}
          </>
        }
      >
        <Checkbox
          checked={on}
          disabled={locked}
          aria-label={`${label} ${code}`}
          className={conflicting ? "rounded outline outline-red-400" : undefined}
          onChange={(event) => onToggle(code, event.target.checked)}
        >
          {label || null}
        </Checkbox>
      </Tooltip>
    );
  }

  return (
    <div className="mt-2">
      <div className={`${GRID} pb-1`}>
        <span />
        {MATRIX_ACTIONS.map((action) => (
          <Text key={action} type="secondary" className="text-center text-xs">
            {actions[action]}
          </Text>
        ))}
      </div>

      <ul className="divide-y divide-black/5">
        {rows.map((row) => {
          const name = rowLabels[row.key] ?? row.key;

          return (
            <li key={row.key} className="py-1.5">
              <div className={GRID}>
                <span className="min-w-0 truncate">{name}</span>
                {MATRIX_ACTIONS.map((action) => {
                  const code = row.cells[action];
                  return (
                    <span key={action} className="flex justify-center">
                      {code ? (
                        box(code, "")
                      ) : (
                        <Text type="secondary">{noCell}</Text>
                      )}
                    </span>
                  );
                })}
              </div>

              {row.chips.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                  {row.chips.map((code) =>
                    box(code, thaiForPermission(code) || code.slice(row.key.length + 1)),
                  )}
                </div>
              )}

              {row.key === "crm.customer" && tabCodes.length > 0 && (
                <CustomerTabToggles
                  codes={tabCodes}
                  checked={checked}
                  onToggle={onToggle}
                />
              )}
            </li>
          );
        })}
      </ul>

      {/* a search that found only tabs filtered the "ลูกค้า" row away */}
      {tabCodes.length > 0 && !rows.some((row) => row.key === "crm.customer") && (
        <CustomerTabToggles codes={tabCodes} checked={checked} onToggle={onToggle} />
      )}
    </div>
  );
}

/** The customer page's tabs, one toggle each, in the order the page shows them. */
function CustomerTabToggles({
  codes,
  checked,
  onToggle,
}: Pick<Props, "codes" | "checked" | "onToggle">) {
  const { customerTabs, needs, orWord, rows: rowLabels } = messages.roleAdmin.matrix;
  const tabs = CUSTOMER_TABS.filter((tab) => codes.includes(tab.code));
  const open = tabs.filter((tab) => checked.includes(tab.code)).length;

  return (
    <div className="mt-2 rounded-lg bg-[var(--app-surface-sunken)] p-2.5">
      <Text type="secondary" className="text-xs">
        {customerTabs(open, tabs.length)}
      </Text>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5 2xl:grid-cols-3">
        {tabs.map((tab) => {
          const on = checked.includes(tab.code);
          // ticked, but the module its rows come from is not: the tab stays hidden
          const pairMissing =
            on && !pairHeld(tab.pair, (code) => checked.includes(code));
          const pairName =
            tab.pair === null
              ? ""
              : (typeof tab.pair === "string" ? [tab.pair] : tab.pair)
                  .map(
                    (code) =>
                      thaiForPermission(code) ||
                      (rowLabels[code.split(".").slice(0, 2).join(".")] ??
                        code),
                  )
                  .join(orWord);

          return (
            <button
              key={tab.code}
              type="button"
              aria-pressed={on}
              title={tab.code}
              onClick={() => onToggle(tab.code, !on)}
              className={`flex min-h-8 flex-col justify-center rounded-md border px-2 py-1 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-primary)] ${
                on
                  ? "border-[var(--app-primary)] bg-[var(--app-primary-soft)] text-[var(--app-primary)]"
                  : "border-[var(--app-border-soft)] bg-[var(--app-surface)] text-[var(--app-text-secondary)] hover:border-[var(--app-border)]"
              }`}
            >
              <span className="flex w-full items-center gap-1.5">
                <CheckOutlined
                  aria-hidden
                  className={`text-xs ${on ? "" : "invisible"}`}
                />
                <span className="min-w-0 flex-1 truncate">{tab.label}</span>
              </span>
              {pairMissing && (
                <span className="flex items-center gap-1 pl-[1.125rem] text-xs text-[var(--app-warning)]">
                  <WarningOutlined aria-hidden />
                  {needs(pairName)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
