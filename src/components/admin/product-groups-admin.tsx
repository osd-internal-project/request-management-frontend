"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card, Checkbox, Input, Space, Switch } from "antd";
import Text from "antd/es/typography/Text";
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

/**
 * Product Group และ Sub Product ของ Lead — the whole list is saved at once, in
 * this order (PATCH admin/crm/config `product_groups`).
 */
export function ProductGroupsAdmin({
  groups,
}: {
  groups: LeadProductGroupOption[];
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [rows, setRows] = useState(() => toRows(groups));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  async function save() {
    setBusy(true);
    setError(null);
    // a row left blank was never filled in — not sent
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
    setDirty(false);
    message.success(m.saved);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {error && <Alert type="error" showIcon title={error} />}

      {rows.map((row, index) => (
        <Card
          key={row.key}
          size="small"
          title={
            <div className="flex flex-wrap items-center gap-2 py-1">
              <Input
                style={{ width: 280 }}
                placeholder={m.groupName}
                aria-label={m.groupName}
                maxLength={100}
                value={row.name}
                onChange={(e) => patchGroup(row.key, { name: e.target.value })}
              />
              <Switch
                size="small"
                checked={row.active}
                aria-label={m.active}
                onChange={(active) => patchGroup(row.key, { active })}
              />
              <Text type="secondary" className="text-xs font-normal">
                {m.active}
              </Text>
              <Checkbox
                className="font-normal"
                checked={row.solution}
                onChange={(e) =>
                  patchGroup(row.key, { solution: e.target.checked })
                }
              >
                {m.solution}
              </Checkbox>
            </div>
          }
          extra={
            <Space size={0}>
              <Button
                type="text"
                size="small"
                aria-label={m.moveUp}
                disabled={index === 0}
                onClick={() => change((list) => moved(list, index, -1))}
              >
                ↑
              </Button>
              <Button
                type="text"
                size="small"
                aria-label={m.moveDown}
                disabled={index === rows.length - 1}
                onClick={() => change((list) => moved(list, index, 1))}
              >
                ↓
              </Button>
              <Button
                type="text"
                size="small"
                danger
                aria-label={m.remove}
                onClick={() =>
                  change((list) => list.filter((one) => one.key !== row.key))
                }
              >
                ✕
              </Button>
            </Space>
          }
        >
          {row.solution ? (
            <Text type="secondary" className="text-xs">
              {m.solutionHint}
            </Text>
          ) : (
            <>
              {row.subs.length === 0 && (
                <Text type="secondary" className="mb-2 block text-xs">
                  {m.noSubs}
                </Text>
              )}
              <div className="space-y-2">
                {row.subs.map((sub, subIndex) => (
                  <div
                    key={sub.key}
                    className="flex flex-wrap items-center gap-2"
                  >
                    <Input
                      style={{ width: 280 }}
                      placeholder={m.subName}
                      aria-label={m.subName}
                      maxLength={100}
                      value={sub.name}
                      onChange={(e) =>
                        changeSubs(row.key, (subs) =>
                          subs.map((one) =>
                            one.key === sub.key
                              ? { ...one, name: e.target.value }
                              : one,
                          ),
                        )
                      }
                    />
                    <Switch
                      size="small"
                      checked={sub.active}
                      aria-label={m.active}
                      onChange={(active) =>
                        changeSubs(row.key, (subs) =>
                          subs.map((one) =>
                            one.key === sub.key ? { ...one, active } : one,
                          ),
                        )
                      }
                    />
                    <Text type="secondary" className="text-xs">
                      {m.active}
                    </Text>
                    <Button
                      type="text"
                      size="small"
                      aria-label={m.moveUp}
                      disabled={subIndex === 0}
                      onClick={() =>
                        changeSubs(row.key, (subs) =>
                          moved(subs, subIndex, -1),
                        )
                      }
                    >
                      ↑
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      aria-label={m.moveDown}
                      disabled={subIndex === row.subs.length - 1}
                      onClick={() =>
                        changeSubs(row.key, (subs) => moved(subs, subIndex, 1))
                      }
                    >
                      ↓
                    </Button>
                    <Button
                      type="text"
                      size="small"
                      danger
                      aria-label={m.remove}
                      onClick={() =>
                        changeSubs(row.key, (subs) =>
                          subs.filter((one) => one.key !== sub.key),
                        )
                      }
                    >
                      ✕
                    </Button>
                  </div>
                ))}
              </div>
              <Button
                size="small"
                className="mt-3"
                onClick={() =>
                  changeSubs(row.key, (subs) => [
                    ...subs,
                    { key: nextKey++, name: "", active: true },
                  ])
                }
              >
                {m.addSub}
              </Button>
            </>
          )}
        </Card>
      ))}

      <Space>
        <Button
          onClick={() =>
            change((list) => [
              ...list,
              {
                key: nextKey++,
                name: "",
                active: true,
                solution: false,
                subs: [],
              },
            ])
          }
        >
          {m.addGroup}
        </Button>
        <Button type="primary" loading={busy} onClick={() => void save()}>
          {m.save}
        </Button>
        {dirty && (
          <Text type="warning" className="text-xs">
            {m.unsaved}
          </Text>
        )}
      </Space>
    </div>
  );
}
