"use client";

import { useEffect, useState } from "react";
import { SearchSelect } from "@/components/ui/search-select";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";
import type { LeadSourceOption } from "@/lib/api/types";

// one request a page load, shared by the list, the board, the detail and the forms
let loading: Promise<LeadSourceOption[]> | null = null;

function loadLeadSources() {
  loading ??= appApi<LeadSourceOption[]>("leads/sources").then((result) => {
    if (result.ok) return result.data;
    loading = null; // a failed read is asked again, not remembered
    return [];
  });
  return loading;
}

/** After ตั้งค่า CRM saves a new list — the next reader asks again. */
export function resetLeadSources() {
  loading = null;
}

/** The company's "แหล่งที่มา" choices (ตั้งค่า CRM), inactive included. */
export function useLeadSources() {
  const [sources, setSources] = useState<LeadSourceOption[]>([]);

  useEffect(() => {
    let alive = true;
    void loadLeadSources().then((rows) => {
      if (alive) setSources(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  return sources;
}

/** The name of a saved code; a code outside the list (older free text, an intake channel) shows as it is. */
export function leadSourceLabel(sources: LeadSourceOption[], code: string) {
  const key = code.trim().toLowerCase();
  return sources.find((source) => source.code === key)?.label ?? code;
}

/** แหล่งที่มา as a dropdown — works as a `Form.Item` child or controlled by hand. */
export function LeadSourceSelect({
  value,
  onChange,
}: {
  value?: string | null;
  onChange?: (value: string | null) => void;
}) {
  const sources = useLeadSources();
  const current = value?.trim() ? value.trim() : undefined;
  const known = sources.find((source) => source.code === current?.toLowerCase());

  const options = sources
    .filter((source) => source.active || source.code === known?.code)
    .map((source) => ({ value: source.code, label: source.label }));
  // what the Lead already holds stays selectable even when it is not in the list
  if (current && !known) options.push({ value: current, label: current });

  return (
    <SearchSelect<string>
      className="w-full"
      allowClear
      placeholder={messages.sales.leads.form.source}
      value={known?.code ?? current}
      onChange={(next) => onChange?.(next ?? null)}
      options={options}
    />
  );
}
