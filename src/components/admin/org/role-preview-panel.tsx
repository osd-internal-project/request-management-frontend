"use client";

import { useMemo, useState } from "react";
import { Card, Select, Tag } from "antd";
import Text from "antd/es/typography/Text";
import { menuEntriesFor } from "@/app/configs/menu";
import type { RoleRow } from "@/lib/api/types";
import { messages } from "@/lib/messages";
import {
  previewOf,
  rolesGranting,
  type SeenItem,
} from "@/lib/org/role-preview";

const mp = messages.roleAdmin.preview;

function SeenList({ items }: { readonly items: readonly SeenItem[] }) {
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item) =>
        item.seen ? (
          <Tag key={item.label} color="blue" className="m-0!">
            {item.label}
          </Tag>
        ) : (
          <Tag key={item.label} className="m-0! line-through opacity-60">
            {item.label}
          </Tag>
        ),
      )}
    </div>
  );
}

/**
 * What a permission set opens on screen — menus, customer tabs, AI jobs — so an
 * admin sees the effect of a tick before saving it (design 30 พ.ย. 2569).
 */
export function RolePreviewPanel({
  permissions,
  title = mp.title,
}: {
  readonly permissions: readonly string[];
  readonly title?: string;
}) {
  const preview = useMemo(() => previewOf(permissions), [permissions]);
  const seenAgents = preview.agents.filter((job) => job.seen).length;

  return (
    <Card size="small" title={title}>
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-col gap-1">
          <Text type="secondary" className="text-xs">
            {mp.menus}
          </Text>
          {preview.menus.length === 0 ? (
            <Text type="secondary">{mp.noMenus}</Text>
          ) : (
            preview.menus.map(({ group, entries }) => (
              <div key={group} className="flex flex-col gap-1">
                <Text strong className="text-xs">
                  {group}
                </Text>
                <div className="flex flex-wrap gap-1">
                  {entries.map((entry) => (
                    <Tag key={entry.href} color="blue" className="m-0!">
                      {entry.label}
                    </Tag>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Text type="secondary" className="text-xs">
            {mp.customerTabs}
          </Text>
          {preview.customerTabs.length === 0 ? (
            <Text type="secondary">{mp.noCustomer}</Text>
          ) : (
            <SeenList items={preview.customerTabs} />
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Text type="secondary" className="text-xs">
            {mp.agents} · {mp.seenCount(seenAgents, preview.agents.length)}
          </Text>
          <SeenList items={preview.agents} />
        </div>
      </div>
    </Card>
  );
}

/** "ทำไมไม่เห็นเมนูนี้" — the right a menu needs and the roles that carry it. */
export function WhyNotSeen({
  permissions,
  roles,
}: {
  readonly permissions: readonly string[];
  readonly roles: readonly RoleRow[];
}) {
  const [href, setHref] = useState<string | null>(null);
  const gated = useMemo(
    () =>
      menuEntriesFor(
        roles.flatMap((role) =>
          role.permissions.map((row) => row.permissionCode),
        ),
      ),
    [roles],
  );
  const entry = gated.find((each) => each.href === href) ?? null;
  const needs = entry?.permissions ?? [];
  const seen = needs.some((code) => permissions.includes(code));
  const granting = [
    ...new Map(
      needs
        .flatMap((code) => rolesGranting(code, roles))
        .map((role) => [role.id, role]),
    ).values(),
  ];

  return (
    <div className="flex flex-col gap-1 text-sm">
      <Text type="secondary" className="text-xs">
        {mp.whyTitle}
      </Text>
      <Select
        size="small"
        showSearch
        allowClear
        placeholder={mp.whyPick}
        value={href ?? undefined}
        onChange={(value: string | undefined) => setHref(value ?? null)}
        optionFilterProp="label"
        options={gated.map((each) => ({
          value: each.href,
          label: `${each.group} · ${each.label}`,
        }))}
      />
      {entry &&
        (seen ? (
          <Text type="success">{mp.whySeen}</Text>
        ) : (
          <>
            <Text>{mp.whyMissing(needs.join(" / "))}</Text>
            <Text type="secondary">
              {granting.length
                ? mp.whyRoles(granting.map((role) => role.name).join(", "))
                : mp.whyNoRole}
            </Text>
          </>
        ))}
    </div>
  );
}
