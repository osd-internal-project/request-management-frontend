"use client";

import { useEffect, useState } from "react";
import type { DefaultOptionType } from "antd/es/select";
import { SearchSelect } from "@/components/ui/search-select";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";
import type { LeadProductGroupOption } from "@/lib/api/types";

const m = messages.sales.leads.form;

/** A Solution Lead keeps its several Sub Products in one column, joined by this. */
const SEPARATOR = ", ";

// one request a page load, shared by both dropdowns
let loading: Promise<LeadProductGroupOption[]> | null = null;

function loadProductGroups() {
  loading ??= appApi<LeadProductGroupOption[]>("leads/product-groups").then(
    (result) => {
      if (result.ok) return result.data;
      loading = null; // a failed read is asked again, not remembered
      return [];
    },
  );
  return loading;
}

/** After ตั้งค่า Product Group saves a new list — the next reader asks again. */
export function resetLeadProductGroups() {
  loading = null;
}

/** The company's Product Groups with their Sub Products, inactive included. */
export function useLeadProductGroups() {
  const [groups, setGroups] = useState<LeadProductGroupOption[]>([]);

  useEffect(() => {
    let alive = true;
    void loadProductGroups().then((rows) => {
      if (alive) setGroups(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  return groups;
}

const same = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

export function splitSubProducts(value: string | null | undefined): string[] {
  return [
    ...new Set(
      (value ?? "")
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  ];
}

/** Product Group as a dropdown — a `Form.Item` child. */
export function ProductGroupSelect({
  value,
  onChange,
  onPicked,
}: {
  value?: string | null;
  onChange?: (value: string | null) => void;
  /** The user changed the group (not the form loading a value). */
  onPicked?: (value: string | null) => void;
}) {
  const groups = useLeadProductGroups();
  const current = value?.trim() ? value.trim() : undefined;
  const known = groups.find((group) => current && same(group.name, current));

  const options = groups
    .filter((group) => group.active || group === known)
    .map((group) => ({ value: group.name, label: group.name }));
  // what the Lead already holds stays selectable even when it is not in the list
  if (current && !known) options.push({ value: current, label: current });

  return (
    <SearchSelect<string>
      className="w-full"
      allowClear
      placeholder={m.productGroupPick}
      value={known?.name ?? current}
      onChange={(next) => {
        onChange?.(next ?? null);
        onPicked?.(next ?? null);
      }}
      options={options}
    />
  );
}

/**
 * Sub Product as a dropdown — a `Form.Item` child. An ordinary group offers
 * its own; a Solution group offers every group's, several at once, kept in
 * the one column joined by a comma.
 */
export function SubProductSelect({
  value,
  onChange,
  group,
}: {
  value?: string | null;
  onChange?: (value: string | null) => void;
  /** The Product Group picked on the same form. */
  group?: string | null;
}) {
  const groups = useLeadProductGroups();
  const picked = groups.find((row) => group && same(row.name, group));
  const held = splitSubProducts(value);
  const isHeld = (name: string) => held.some((one) => same(one, name));

  // a Solution, or no known group: every group's Sub Products, under its name
  const fromAll = !picked || picked.solution;
  const seen = new Set<string>();
  const sections = (fromAll ? groups : [picked])
    .filter((row) => !row.solution && (row.active || row === picked))
    .map((row) => ({
      label: row.name,
      options: row.subProducts
        .filter((sub) => sub.active || isHeld(sub.name))
        .filter((sub) => {
          // the same name under two groups is offered once
          const key = sub.name.trim().toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((sub) => ({ value: sub.name, label: sub.name })),
    }))
    .filter((section) => section.options.length > 0);

  // what the Lead already holds stays selectable even when it is not in the list
  const known = sections.flatMap((section) => section.options);
  const extra = held
    .filter((name) => !known.some((option) => same(option.value, name)))
    .map((name) => ({ value: name, label: name }));
  const options: DefaultOptionType[] = [
    ...(fromAll ? sections : known),
    ...extra,
  ];
  const valueOf = (name: string) =>
    known.find((option) => same(option.value, name))?.value ?? name;

  if (picked?.solution) {
    return (
      <SearchSelect<string[], DefaultOptionType>
        className="w-full"
        mode="multiple"
        allowClear
        maxTagCount="responsive"
        placeholder={m.subProductPickMany}
        value={held.map(valueOf)}
        onChange={(next) => onChange?.(next.join(SEPARATOR) || null)}
        options={options}
      />
    );
  }

  const current = value?.trim() ? value.trim() : undefined;
  return (
    <SearchSelect<string, DefaultOptionType>
      className="w-full"
      allowClear
      placeholder={m.subProductPick}
      // a single pick; several held from an earlier Solution show as they are
      value={current && held.length === 1 ? valueOf(held[0]) : current}
      onChange={(next) => onChange?.(next ?? null)}
      options={
        current && held.length > 1
          ? [...options, { value: current, label: current }]
          : options
      }
    />
  );
}
