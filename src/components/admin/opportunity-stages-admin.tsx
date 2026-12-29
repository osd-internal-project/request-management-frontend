"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card, Input, Select, Switch, Tag } from "antd";
import Text from "antd/es/typography/Text";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import {
  isOpportunityOpen,
  resetOpportunityStages,
} from "@/components/crm/opportunities/opportunity-stages";
import { adminApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";
import type { OpportunityStageOption } from "@/lib/api/types";

const m = messages.customers.admin.opportunityStages;

/** Stages the backend itself writes — renamed and reordered, never removed or switched off. */
const SYSTEM_CODES = ["qualifying", "proposing", "negotiating", "won", "lost"];
const COLORS = [
  "default",
  "blue",
  "geekblue",
  "cyan",
  "purple",
  "magenta",
  "gold",
  "orange",
  "volcano",
  "lime",
  "green",
  "red",
];
const CODE_PATTERN = /^[a-z][a-z0-9_]{0,39}$/;

interface Row extends OpportunityStageOption {
  key: number;
}

let nextKey = 1;

/** A code suggested from the name: "Demo / POC" → "demo_poc". */
function codeFrom(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+|_+$/g, "")
    .slice(0, 40);
}

function kindLabel(code: string): string {
  if (code === "won") return m.kindWon;
  if (code === "lost") return m.kindLost;
  return m.kindOpen;
}

/**
 * สถานะของโอกาสการขาย — one list, saved whole and in this order
 * (PATCH admin/crm/config `opportunity_stages`).
 */
export function OpportunityStagesAdmin({
  stages,
}: {
  stages: OpportunityStageOption[];
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [rows, setRows] = useState<Row[]>(() =>
    stages.map((stage) => ({ ...stage, key: nextKey++ })),
  );
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  /** null = follow the name. */
  const [newCode, setNewCode] = useState<string | null>(null);

  const startCode = rows.find(
    (row) => row.active && isOpportunityOpen(row.code),
  )?.code;
  const draftCode = newCode ?? codeFrom(newName);

  function change(update: (list: Row[]) => Row[]) {
    setRows(update);
    setDirty(true);
  }

  function patch(key: number, value: Partial<Row>) {
    change((list) =>
      list.map((row) => (row.key === key ? { ...row, ...value } : row)),
    );
  }

  function move(index: number, by: -1 | 1) {
    change((list) => {
      const target = index + by;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function add() {
    const label = newName.trim();
    if (!label) return;
    if (!CODE_PATTERN.test(draftCode)) {
      setError(m.codeInvalid);
      return;
    }
    if (rows.some((row) => row.code === draftCode)) {
      setError(m.codeTaken);
      return;
    }
    setError(null);
    // a new stage goes in before the closed ones, where an open stage belongs
    change((list) => {
      const firstClosed = list.findIndex((row) => !isOpportunityOpen(row.code));
      const at = firstClosed < 0 ? list.length : firstClosed;
      const row: Row = {
        key: nextKey++,
        code: draftCode,
        label,
        color: "default",
        active: true,
      };
      return [...list.slice(0, at), row, ...list.slice(at)];
    });
    setNewName("");
    setNewCode(null);
  }

  async function save() {
    if (rows.some((row) => !row.label.trim())) {
      setError(m.nameRequired);
      return;
    }
    setBusy(true);
    setError(null);
    const result = await adminApi("crm/config", {
      method: "PATCH",
      body: JSON.stringify({
        opportunity_stages: rows.map((row) => ({
          code: row.code,
          label: row.label.trim(),
          color: row.color,
          active: row.active,
        })),
      }),
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    resetOpportunityStages();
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

      <Card size="small" className="max-w-4xl">
        <div className="mb-3 flex items-center justify-between">
          <span className="font-semibold">{m.listTitle}</span>
          <Text type="secondary" className="text-xs">
            {m.count(rows.length)}
          </Text>
        </div>

        <div className="space-y-2">
          {rows.map((row, index) => {
            const system = SYSTEM_CODES.includes(row.code);
            return (
              <div
                key={row.key}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2"
              >
                <Text type="secondary" className="w-5 text-right text-xs">
                  {index + 1}
                </Text>
                {/* name over its code: the pair keeps its width on a narrow screen */}
                <div className="min-w-44 flex-1 basis-44">
                  <Input
                    size="small"
                    maxLength={100}
                    aria-label={m.name}
                    value={row.label}
                    onChange={(e) => patch(row.key, { label: e.target.value })}
                  />
                  <Text type="secondary" className="mt-0.5 block text-xs">
                    {m.code}: <Text code>{row.code}</Text>
                  </Text>
                </div>
                <Select
                  size="small"
                  className="w-28"
                  aria-label={m.color}
                  value={row.color}
                  onChange={(color) => patch(row.key, { color })}
                  options={[...new Set([...COLORS, row.color])].map(
                    (color) => ({
                      value: color,
                      label: (
                        <Tag color={color} className="m-0!">
                          {color}
                        </Tag>
                      ),
                    }),
                  )}
                />
                <div className="flex w-36 flex-wrap items-center gap-1">
                  <Tag className="m-0! text-xs">{kindLabel(row.code)}</Tag>
                  {system && (
                    <Tag color="blue" className="m-0! text-xs">
                      {m.systemTag}
                    </Tag>
                  )}
                  {row.code === startCode && (
                    <Tag color="green" className="m-0! text-xs">
                      {m.startTag}
                    </Tag>
                  )}
                  {!row.active && (
                    <Tag className="m-0! text-xs">{m.inactiveTag}</Tag>
                  )}
                </div>
                <Switch
                  size="small"
                  checked={row.active}
                  disabled={system}
                  aria-label={m.active}
                  onChange={(active) => patch(row.key, { active })}
                />
                <div className="flex shrink-0 items-center">
                  <Button
                    type="text"
                    size="small"
                    aria-label={m.moveUp}
                    disabled={index === 0}
                    icon={<ArrowUp size={14} />}
                    onClick={() => move(index, -1)}
                  />
                  <Button
                    type="text"
                    size="small"
                    aria-label={m.moveDown}
                    disabled={index === rows.length - 1}
                    icon={<ArrowDown size={14} />}
                    onClick={() => move(index, 1)}
                  />
                  <Button
                    type="text"
                    size="small"
                    danger
                    aria-label={m.remove}
                    disabled={system}
                    icon={<Trash2 size={14} />}
                    onClick={() =>
                      change((list) =>
                        list.filter((one) => one.key !== row.key),
                      )
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <Input
            className="min-w-48 flex-1"
            placeholder={m.addNamePlaceholder}
            aria-label={m.addNamePlaceholder}
            maxLength={100}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onPressEnter={add}
          />
          <Input
            className="w-52"
            placeholder={m.addCodePlaceholder}
            aria-label={m.code}
            maxLength={40}
            value={draftCode}
            onChange={(e) => setNewCode(e.target.value.toLowerCase())}
            onPressEnter={add}
          />
          <Button icon={<Plus size={14} />} onClick={add}>
            {m.add}
          </Button>
        </div>
        <Text type="secondary" className="mt-2 block text-xs">
          {m.codeHint}
        </Text>
        <Text type="secondary" className="block text-xs">
          {m.systemHint}
        </Text>
      </Card>
    </div>
  );
}
