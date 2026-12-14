"use client";

import { useEffect, useState } from "react";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";
import { SearchSelect } from "@/components/ui/search-select";

interface ProjectTypeOption {
  readonly code: string;
  readonly name: string;
}

/** Loaded once per page: every form on it picks from the same list. */
let cached: Promise<ProjectTypeOption[]> | null = null;

function loadProjectTypes(): Promise<ProjectTypeOption[]> {
  cached ??= appApi<ProjectTypeOption[]>("presales/project-types").then(
    (result) => (result.ok ? result.data : []),
  );
  return cached;
}

/**
 * CD-297 — a field tagged `x-options-source: presales_project_types`; the
 * answer is stored as "code - name", like a Cost Center.
 */
export function ProjectTypeSelect({
  value,
  onChange,
}: {
  readonly value: string | undefined;
  readonly onChange: (value: unknown) => void;
}) {
  const [options, setOptions] = useState<ProjectTypeOption[]>([]);

  useEffect(() => {
    let live = true;
    void loadProjectTypes().then((rows) => {
      if (live) setOptions(rows);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <SearchSelect
      className="w-full"
      allowClear
      placeholder={messages.presales.projectTypes.pick}
      value={value}
      onChange={onChange}
      options={options.map((row) => ({
        value: `${row.code} - ${row.name}`,
        label: row.name,
      }))}
    />
  );
}
