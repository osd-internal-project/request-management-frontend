import { menuEntriesFor, type MenuEntry } from "@/app/configs/menu";
import type { RoleRow } from "@/lib/api/types";
import { messages } from "@/lib/messages";

const mp = messages.roleAdmin.preview;

/**
 * Customer-detail tabs and the right each needs — mirrors the gates in
 * `components/crm/customers/customer-detail.tsx`; `null` = every viewer.
 */
const CUSTOMER_TABS: readonly { label: string; needs: string | null }[] = [
  { label: mp.tabs.contacts, needs: null },
  { label: mp.tabs.addresses, needs: null },
  { label: mp.tabs.groups, needs: null },
  { label: mp.tabs.accountPlan, needs: "crm.keeper.read" },
  { label: mp.tabs.opportunities, needs: "crm.deal.read" },
  { label: mp.tabs.quotations, needs: "crm.quotation.read" },
  { label: mp.tabs.pricingExceptions, needs: "crm.sales.read" },
  { label: mp.tabs.versions, needs: "crm.sales.read" },
  { label: mp.tabs.installed, needs: "service.asset.read" },
  { label: mp.tabs.saleOrders, needs: "crm.order.read" },
  { label: mp.tabs.requests, needs: "request.read" },
  { label: mp.tabs.contracts, needs: null },
  { label: mp.tabs.projects, needs: null },
  { label: mp.tabs.cases, needs: "request.read" },
  { label: mp.tabs.history, needs: null },
  { label: mp.tabs.timeline, needs: null },
  { label: mp.tabs.kyc, needs: null },
  { label: mp.tabs.financials, needs: "crm.customer.financial.read" },
];

const AGENT_JOBS: readonly { label: string; read: string }[] = [
  { label: mp.agentJobs.find, read: "agent.find.read" },
  { label: mp.agentJobs.research, read: "agent.research.read" },
  { label: mp.agentJobs.products, read: "agent.products.read" },
  { label: mp.agentJobs.proposal, read: "agent.proposal.read" },
];

export interface SeenItem {
  readonly label: string;
  readonly seen: boolean;
}

export interface Preview {
  /** Menu groups with at least one gated entry this set opens. */
  readonly menus: readonly { group: string; entries: readonly MenuEntry[] }[];
  /** Empty when the set cannot open the customer register at all. */
  readonly customerTabs: readonly SeenItem[];
  readonly agents: readonly SeenItem[];
}

/** Every permission the given roles carry, deduplicated. */
export function permissionsOfRoles(
  roleIds: readonly string[],
  roles: readonly RoleRow[],
): string[] {
  const out = new Set<string>();
  for (const role of roles) {
    if (!roleIds.includes(role.id)) continue;
    for (const row of role.permissions) out.add(row.permissionCode);
  }
  return [...out];
}

/** What a holder of these permissions sees — menus, customer tabs, AI jobs. */
export function previewOf(permissions: readonly string[]): Preview {
  const groups = new Map<string, MenuEntry[]>();
  for (const entry of menuEntriesFor(permissions)) {
    groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);
  }
  const can = (code: string | null) =>
    code === null || permissions.includes(code);
  return {
    menus: [...groups].map(([group, entries]) => ({ group, entries })),
    customerTabs: permissions.includes("crm.customer.read")
      ? CUSTOMER_TABS.map((tab) => ({ label: tab.label, seen: can(tab.needs) }))
      : [],
    agents: AGENT_JOBS.map((job) => ({
      label: job.label,
      seen: can(job.read),
    })),
  };
}

/** The roles that would open `permission`, for "ทำไมไม่เห็นเมนูนี้". */
export function rolesGranting(
  permission: string,
  roles: readonly RoleRow[],
): RoleRow[] {
  return roles.filter(
    (role) =>
      role.active &&
      role.permissions.some((row) => row.permissionCode === permission),
  );
}
