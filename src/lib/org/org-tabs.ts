/**
 * The tabs of `/pages/admin/org` (30 พ.ย. 2569: ผังทีม · คน · บทบาท). The two
 * retired keys still open where their content moved, so old links keep working.
 */
export const ORG_TAB_KEYS = ["tree", "people", "roles"] as const;

export type OrgTabKey = (typeof ORG_TAB_KEYS)[number];

const MOVED: Readonly<Record<string, OrgTabKey>> = {
  scope: "tree",
  keycloak: "roles",
};

export function toOrgTab(value: string | undefined): OrgTabKey {
  const key = value ?? "";
  const found = ORG_TAB_KEYS.find((each) => each === key);
  return found ?? MOVED[key] ?? "tree";
}
