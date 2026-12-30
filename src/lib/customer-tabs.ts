import { messages } from "@/lib/messages";

const m = messages.customers;

/**
 * แท็บหน้าลูกค้า 360° ตามลำดับบนจอ (2 ธ.ค. 2569) — สิทธิ์ของแท็บ + สิทธิ์ของ
 * module ที่ข้อมูลแท็บนั้นมาจาก (`pair`, null = ข้อมูลของลูกค้าเอง, หลายตัว = ถือตัวใดตัวหนึ่ง). แท็บขึ้นเมื่อถือทั้งสอง
 * และหลังบ้านตรวจรหัสเดียวกัน (`CUSTOMER_TABS` ใน backend `customer-tabs.ts`).
 */
export const CUSTOMER_TABS = [
  { key: "contacts", code: "c360.contacts.read", pair: null, label: m.detail.tabContacts },
  { key: "account", code: "c360.account.read", pair: "crm.keeper.read", label: m.detail.tabAccount },
  { key: "locations", code: "c360.locations.read", pair: null, label: m.detail.tabLocations },
  { key: "branchCustomers", code: "c360.branches.read", pair: null, label: m.detail.tabBranchCustomers },
  { key: "segments", code: "c360.segments.read", pair: null, label: m.form.sectionSegments },
  { key: "opportunities", code: "c360.deals.read", pair: "crm.deal.read", label: m.detail.tabOpportunities },
  { key: "quotations", code: "c360.quotations.read", pair: "crm.quotation.read", label: m.detail.tabQuotations },
  { key: "pricingExceptions", code: "c360.pricing-exceptions.read", pair: "crm.sales.read", label: messages.pricing.exceptions.tab },
  { key: "softwareVersions", code: "c360.versions.read", pair: "crm.sales.read", label: messages.projects.releases.customerTab },
  { key: "installedBase", code: "c360.installed-base.read", pair: "service.asset.read", label: messages.service.assets.tab },
  { key: "entitlements", code: "c360.entitlements.read", pair: "service.asset.read", label: messages.service.assets.entitlements.title },
  { key: "saleOrders", code: "c360.orders.read", pair: "crm.order.read", label: m.detail.tabSaleOrders },
  { key: "requests", code: "c360.requests.read", pair: "request.read", label: m.detail.tabRequests },
  { key: "coordination", code: "c360.coordination.read", pair: ["ticket.read", "calllog.read"], label: m.detail.coordination.tab },
  { key: "contracts", code: "c360.contracts.read", pair: null, label: m.detail.futureTabs.contracts.label },
  { key: "projects", code: "c360.projects.read", pair: null, label: m.detail.projects.tab },
  { key: "cases", code: "c360.cases.read", pair: "request.read", label: m.detail.futureTabs.cases.label },
  { key: "history", code: "c360.history.read", pair: null, label: m.detail.tabHistory },
  { key: "timeline", code: "c360.timeline.read", pair: null, label: m.detail.tabTimeline },
  { key: "kyc", code: "c360.kyc.read", pair: null, label: m.kyc.tab },
  { key: "financials", code: "c360.financials.read", pair: "crm.customer.financial.read", label: m.detail.tabFinancials },
  { key: "assets", code: "c360.assets.read", pair: "service.asset.read", label: m.detail.futureTabs.assets.label },
] as const;

export type CustomerTab = (typeof CUSTOMER_TABS)[number];
export type CustomerTabKey = CustomerTab["key"];

/** Whether the module a tab's rows come from is open — any one of them will do. */
export const pairHeld = (
  pair: CustomerTab["pair"],
  has: (code: string) => boolean,
): boolean =>
  pair === null || (typeof pair === "string" ? [pair] : pair).some(has);

/** The tabs a permission set opens — the customer page itself still needs `crm.customer.read`. */
export function visibleCustomerTabs(
  permissions: readonly string[],
): ReadonlySet<CustomerTabKey> {
  const held = new Set(permissions);
  return new Set(
    CUSTOMER_TABS.filter(
      (tab) =>
        held.has(tab.code) && pairHeld(tab.pair, (code) => held.has(code)),
    ).map((tab) => tab.key),
  );
}
