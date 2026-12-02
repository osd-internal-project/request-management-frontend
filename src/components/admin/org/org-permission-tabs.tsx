"use client";

import type { ReactNode } from "react";
import { Tabs } from "antd";
import { messages } from "@/lib/messages";
import type { OrgTabKey } from "@/lib/org/org-tabs";

/**
 * `ผังทีมและสิทธิ์` — ผังทีม · คน · บทบาท (design 30 พ.ย. 2569, a declared
 * change from §16's four tabs). A client component because `Tabs` owns the open
 * tab; the panels arrive already rendered so each keeps its own data loading.
 */
export function OrgPermissionTabs({
  tree,
  people,
  roles,
  peopleCount,
  rolesCount,
  initialTab = "tree",
}: {
  readonly tree: ReactNode;
  readonly people: ReactNode;
  readonly roles: ReactNode;
  /** R2: the tab labels carry the counts (คน 76 · บทบาท 21). */
  readonly peopleCount: number;
  readonly rolesCount: number;
  /** From `?tab=` — lets an admin link straight to one tab. */
  readonly initialTab?: OrgTabKey;
}) {
  return (
    <Tabs
      defaultActiveKey={initialTab}
      items={[
        { key: "tree", label: messages.org.tabs.tree, children: tree },
        {
          key: "people",
          label: `${messages.org.tabs.people} ${peopleCount}`,
          children: people,
        },
        {
          key: "roles",
          label: `${messages.org.tabs.roles} ${rolesCount}`,
          children: roles,
        },
      ]}
    />
  );
}
