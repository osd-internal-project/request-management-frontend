"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card, Checkbox, Input, Switch, Tag } from "antd";
import Text from "antd/es/typography/Text";
import {
  ArrowDown,
  ArrowUp,
  Layers,
  Pencil,
  Plus,
  Tag as TagIcon,
  Trash2,
} from "lucide-react";
import { resetLeadProductGroups } from "@/components/crm/leads/lead-product-groups";
import { adminApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";
import type { LeadProductGroupOption } from "@/lib/api/types";

const m = messages.customers.admin.productGroups;

interface SubRow {
  key: number;
  name: string;
  active: boolean;
}

interface GroupRow {
  key: number;
  name: string;
  active: boolean;
  solution: boolean;
  subs: SubRow[];
}

let nextKey = 1;

const toRows = (groups: LeadProductGroupOption[]): GroupRow[] =>
  groups.map((group) => ({
    key: nextKey++,
    name: group.name,
    active: group.active,
    solution: group.solution,
    subs: group.subProducts.map((sub) => ({ key: nextKey++, ...sub })),
  }));

function moved<T>(list: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** The three small buttons every row carries, plus an optional rename. */
function RowActions({
  first,
  last,
  onRename,
  onMove,
  onRemove,
}: {
  first: boolean;
  last: boolean;
  onRename?: () => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    // a click on a button must not also select the row it sits in
    <div className="flex shrink-0 items-center" onClick={(e) => e.stopPropagation()}>
      {onRename && (
        <Button
          type="text"
          size="small"
          aria-label={m.rename}
          icon={<Pencil size={14} />}
          onClick={onRename}
        />
      )}
      <Button
        type="text"
        size="small"
        aria-label={m.moveUp}
        disabled={first}
        icon={<ArrowUp size={14} />}
        onClick={() => onMove(-1)}
      />
      <Button
        type="text"
        size="small"
        aria-label={m.moveDown}
        disabled={last}
        icon={<ArrowDown size={14} />}
        onClick={() => onMove(1)}
      />
      <Button
        type="text"
        size="small"
        danger
        aria-label={m.remove}
        icon={<Trash2 size={14} />}
        onClick={onRemove}
      />
    </div>
  );
}

/** A name that turns into an input while it is being renamed. */
function NameCell({
  name,
  editing,
  label,
  className,
  onChange,
  onDone,
}: {
  name: string;
  editing: boolean;
  label: string;
  className?: string;
  onChange: (name: string) => void;
  onDone: () => void;
}) {
  if (!editing) return <span className={className}>{name}</span>;
  return (
    <Input
      autoFocus
      size="small"
      maxLength={100}
      aria-label={label}
      value={name}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onDone}
      onPressEnter={onDone}
    />
  );
}

/** An input with an เพิ่ม button — Enter adds too. */
function AddRow({
  placeholder,
  onAdd,
}: {
  placeholder: string;
  onAdd: (name: string) => void;
}) {
  const [name, setName] = useState("");

  function add() {
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName("");
  }

  return (
    <div className="mt-3 flex gap-2">
      <Input
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onPressEnter={add}
      />
      <Button icon={<Plus size={14} />} onClick={add}>
        {m.add}
      </Button>
    </div>
  );
}

/**
 * Product Group และ Sub Product ของ Lead — groups on the left, the picked
 * group's Sub Products on the right. The whole list is saved at once, in this
 * order (PATCH admin/crm/config `product_groups`).
 */
export function ProductGroupsAdmin({
  groups,
}: {
  groups: LeadProductGroupOption[];
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [rows, setRows] = useState(() => toRows(groups));
  const [pickedKey, setPickedKey] = useState<number | null>(
    () => rows[0]?.key ?? null,
  );
  /** The row (group or Sub Product) whose name is being typed. */
  const [editingKey, setEditingKey] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const picked = rows.find((row) => row.key === pickedKey) ?? null;

  function change(update: (list: GroupRow[]) => GroupRow[]) {
    setRows(update);
    setDirty(true);
  }

  function patchGroup(key: number, patch: Partial<GroupRow>) {
    change((list) =>
      list.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  }

  function changeSubs(key: number, update: (subs: SubRow[]) => SubRow[]) {
    change((list) =>
      list.map((row) =>
        row.key === key ? { ...row, subs: update(row.subs) } : row,
      ),
    );
  }

  function patchSub(groupKey: number, subKey: number, patch: Partial<SubRow>) {
    changeSubs(groupKey, (subs) =>
      subs.map((sub) => (sub.key === subKey ? { ...sub, ...patch } : sub)),
    );
  }

  function removeGroup(key: number) {
    const index = rows.findIndex((row) => row.key === key);
    change((list) => list.filter((row) => row.key !== key));
    // the right side moves to a neighbour instead of going blank
    if (key === pickedKey) {
      setPickedKey((rows[index + 1] ?? rows[index - 1])?.key ?? null);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    setEditingKey(null);
    // a row whose name was emptied is not sent
    const kept = rows
      .map((row) => ({
        ...row,
        subs: row.subs.filter((sub) => sub.name.trim()),
      }))
      .filter((row) => row.name.trim() || row.subs.length > 0);
    const result = await adminApi("crm/config", {
      method: "PATCH",
      body: JSON.stringify({
        product_groups: kept.map((row) => ({
          name: row.name.trim(),
          active: row.active,
          solution: row.solution,
          sub_products: row.solution
            ? []
            : row.subs.map((sub) => ({
                name: sub.name.trim(),
                active: sub.active,
              })),
        })),
      }),
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    resetLeadProductGroups();
    setRows(kept);
    if (!kept.some((row) => row.key === pickedKey)) {
      setPickedKey(kept[0]?.key ?? null);
    }
    setDirty(false);
    message.success(m.saved);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Alert type="error" showIcon title={error} />}

      <div className="flex items-center gap-3">
        <Button type="primary" loading={busy} onClick={() => void save()}>
          {m.save}
        </Button>
        {dirty && (
          <Text type="warning" className="text-xs">
            {m.unsaved}
          </Text>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(280px,380px)_1fr]">
        <Card size="small">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 font-semibold">
              <TagIcon size={16} className="text-blue-600" />
              {m.groupsTitle}
            </span>
            <Text type="secondary" className="text-xs">
              {m.groupCount(rows.length)}
            </Text>
          </div>

          {rows.length === 0 && (
            <Text type="secondary" className="text-xs">
              {m.noGroups}
            </Text>
          )}
          <div className="space-y-2">
            {rows.map((row, index) => {
              const isPicked = row.key === pickedKey;
              return (
                <div
                  key={row.key}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isPicked}
                  onClick={() => setPickedKey(row.key)}
                  onKeyDown={(e) => {
                    if (e.target === e.currentTarget && e.key === "Enter") {
                      setPickedKey(row.key);
                    }
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                    isPicked
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200 bg-gray-50 hover:border-gray-300"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <NameCell
                      name={row.name}
                      editing={editingKey === row.key}
                      label={m.groupName}
                      className={`block truncate ${
                        isPicked ? "font-semibold text-blue-700" : ""
                      } ${row.active ? "" : "text-gray-400 line-through"}`}
                      onChange={(name) => patchGroup(row.key, { name })}
                      onDone={() => setEditingKey(null)}
                    />
                    <div className="mt-0.5 flex items-center gap-1">
                      {row.solution ? (
                        <Tag color="blue" className="m-0! text-xs">
                          {m.solutionTag}
                        </Tag>
                      ) : (
                        <Text type="secondary" className="text-xs">
                          {m.subCount(row.subs.length)}
                        </Text>
                      )}
                      {!row.active && (
                        <Tag className="m-0! text-xs">{m.inactiveTag}</Tag>
                      )}
                    </div>
                  </div>
                  <RowActions
                    first={index === 0}
                    last={index === rows.length - 1}
                    onRename={() => {
                      setPickedKey(row.key);
                      setEditingKey(row.key);
                    }}
                    onMove={(by) => change((list) => moved(list, index, by))}
                    onRemove={() => removeGroup(row.key)}
                  />
                </div>
              );
            })}
          </div>

          <AddRow
            placeholder={m.addGroupPlaceholder}
            onAdd={(name) => {
              const key = nextKey++;
              change((list) => [
                ...list,
                { key, name, active: true, solution: false, subs: [] },
              ]);
              setPickedKey(key);
            }}
          />
        </Card>

        <Card size="small">
          {!picked ? (
            <Text type="secondary" className="text-xs">
              {m.pickGroup}
            </Text>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2 font-semibold">
                  <Layers size={16} className="shrink-0 text-sky-500" />
                  {m.subsTitle}
                  <span className="truncate font-normal text-gray-400">
                    — {picked.name}
                  </span>
                </span>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Switch
                      size="small"
                      checked={picked.active}
                      aria-label={m.active}
                      onChange={(active) => patchGroup(picked.key, { active })}
                    />
                    <Text type="secondary" className="text-xs">
                      {m.active}
                    </Text>
                  </span>
                  <Checkbox
                    checked={picked.solution}
                    onChange={(e) =>
                      patchGroup(picked.key, { solution: e.target.checked })
                    }
                  >
                    {m.solution}
                  </Checkbox>
                  {!picked.solution && (
                    <Text type="secondary" className="text-xs">
                      {m.subTotal(picked.subs.length)}
                    </Text>
                  )}
                </div>
              </div>

              {picked.solution ? (
                <Text type="secondary" className="text-xs">
                  {m.solutionHint}
                </Text>
              ) : (
                <>
                  {picked.subs.length === 0 && (
                    <Text type="secondary" className="text-xs">
                      {m.noSubs}
                    </Text>
                  )}
                  <div className="space-y-2">
                    {picked.subs.map((sub, subIndex) => (
                      <div
                        key={sub.key}
                        className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <NameCell
                            name={sub.name}
                            editing={editingKey === sub.key}
                            label={m.subName}
                            className={`block truncate ${
                              sub.active ? "" : "text-gray-400 line-through"
                            }`}
                            onChange={(name) =>
                              patchSub(picked.key, sub.key, { name })
                            }
                            onDone={() => setEditingKey(null)}
                          />
                        </div>
                        <Switch
                          size="small"
                          checked={sub.active}
                          aria-label={m.active}
                          onChange={(active) =>
                            patchSub(picked.key, sub.key, { active })
                          }
                        />
                        <RowActions
                          first={subIndex === 0}
                          last={subIndex === picked.subs.length - 1}
                          onRename={() => setEditingKey(sub.key)}
                          onMove={(by) =>
                            changeSubs(picked.key, (subs) =>
                              moved(subs, subIndex, by),
                            )
                          }
                          onRemove={() =>
                            changeSubs(picked.key, (subs) =>
                              subs.filter((one) => one.key !== sub.key),
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                  <AddRow
                    placeholder={m.addSubPlaceholder}
                    onAdd={(name) =>
                      changeSubs(picked.key, (subs) => [
                        ...subs,
                        { key: nextKey++, name, active: true },
                      ])
                    }
                  />
                </>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
