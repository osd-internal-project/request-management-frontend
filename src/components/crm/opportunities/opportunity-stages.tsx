"use client";

import { useEffect, useState } from "react";
import { Tag } from "antd";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";
import type { OpportunityStageOption } from "@/lib/api/types";

const m = messages.sales.opportunities;

// one request a page load, shared by the list, the board, the detail and every tag
let loading: Promise<OpportunityStageOption[]> | null = null;

function loadOpportunityStages() {
  loading ??= appApi<OpportunityStageOption[]>("opportunities/stages").then(
    (result) => {
      if (result.ok) return result.data;
      loading = null; // a failed read is asked again, not remembered
      return [];
    },
  );
  return loading;
}

/** After ตั้งค่าสถานะโอกาสการขาย saves a new list — the next reader asks again. */
export function resetOpportunityStages() {
  loading = null;
}

/** ชนะ / แพ้ are the closed stages; every other code is open. */
export function isOpportunityOpen(stage: string): boolean {
  return stage !== "won" && stage !== "lost";
}

/**
 * The company's opportunity stages in display order (ตั้งค่าสถานะโอกาสการขาย),
 * inactive included. Empty until the first read answers.
 */
export function useOpportunityStages() {
  const [stages, setStages] = useState<OpportunityStageOption[]>([]);

  useEffect(() => {
    let alive = true;
    void loadOpportunityStages().then((rows) => {
      if (alive) setStages(rows);
    });
    return () => {
      alive = false;
    };
  }, []);

  return stages;
}

/** Name and colour of a stage — the standard names until the list is read; an unknown code shows as it is. */
export function opportunityStageView(
  stages: OpportunityStageOption[],
  code: string,
) {
  const found = stages.find((stage) => stage.code === code);
  return {
    label: found?.label ?? m.stage[code] ?? code,
    color: found?.color ?? m.stageColor[code] ?? "default",
  };
}

/** The stage as a coloured tag, named from the company's list. */
export function OpportunityStageTag({
  stage,
  className,
}: {
  stage: string;
  className?: string;
}) {
  const view = opportunityStageView(useOpportunityStages(), stage);
  return (
    <Tag color={view.color} className={className}>
      {view.label}
    </Tag>
  );
}
