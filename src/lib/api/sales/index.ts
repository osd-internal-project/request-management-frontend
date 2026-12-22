/**
 * CRM sales API — Lead + โอกาสการขาย (Opportunity). Server-side reads; mutations go
 * through `appApi` from client components, same split as customers.
 */
import { apiGet, type ApiResult } from "../core";
import type {
  DealHandoverView,
  SalesHandover,
  NegotiationRound,
  PhoneReservationsView,
  TradeTermStandard,
  LeadDetail,
  OpportunityActivity,
  OpportunityDetail,
  OpportunityLostReason,
  OpportunityRow,
  LeadRow,
  Paginated,
  TargetAccountRow,
  QuotationDetail,
  QuotationPrintView,
  QuotationRow,
  QuotationStatus,
  ErpSyncStatus,
  SaleOrderRow,
  SaleOrderStatus,
} from "../types";

export async function getLeads(options?: {
  search?: string;
  status?: string;
  view?: "mine";
  campaign_id?: string;
  /** CD-85 — only leads with no customer yet (Getter). */
  new_customer?: boolean;
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<LeadRow>>> {
  const params = new URLSearchParams();
  if (options?.search) params.set("search", options.search);
  if (options?.status) params.set("status", options.status);
  if (options?.view) params.set("view", options.view);
  if (options?.campaign_id) params.set("campaign_id", options.campaign_id);
  if (options?.new_customer) params.set("new_customer", "true");
  params.set("page", String(options?.page ?? 1));
  params.set("page_size", String(options?.page_size ?? 50));
  return apiGet(`leads?${params.toString()}`);
}

export async function getLead(id: string): Promise<ApiResult<LeadDetail>> {
  return apiGet(`leads/${id}`);
}

/** ไฟล์บน Lead (6 พ.ย. 2569) — ล่าสุดก่อน. */
export interface LeadFile {
  id: string;
  lead_id: string;
  kind: "proposal" | "other";
  file_name: string;
  file_no: string | null;
  mime_type: string;
  size_bytes: number;
  /** user = คนวางเอง · agent = AI (Vuvagent) วางผ่าน API */
  source: "user" | "agent";
  uploaded_by: string | null;
  uploaded_at: string;
}

export async function getLeadFiles(id: string): Promise<ApiResult<LeadFile[]>> {
  return apiGet(`leads/${id}/files`);
}

/** งานขายอัตโนมัติ (11 พ.ย. 2569) — สิ่งที่แต่ละ workflow ต้องมี + เหตุที่ติดล่าสุด. */
export interface SalesAutomationCheck {
  key: string;
  ok: boolean;
  label: string;
  detail: string | null;
}

export interface SalesAutomationStatus {
  /** บริษัทมี trigger งานขายอย่างน้อยหนึ่งตัว — ไม่มี = ไม่แสดงการ์ด */
  in_use: boolean;
  ok: boolean;
  issues: {
    id: string;
    step: string;
    action: string;
    code: string;
    message: string;
    hint: string | null;
    occurred_at: string;
  }[];
  steps: {
    key: "base" | "intro" | "quote" | "close";
    label: string;
    ok: boolean;
    checks: SalesAutomationCheck[];
    /** กด "เริ่ม" ขั้นนี้จากการ์ดได้ — ของที่ต้องมีครบและไม่มีรอบที่กำลังเริ่ม */
    can_start: boolean;
    start_note: string | null;
  }[];
}

export async function getLeadSalesAutomation(
  id: string,
): Promise<ApiResult<SalesAutomationStatus>> {
  return apiGet(`leads/${id}/sales-automation`);
}

export async function getOpportunitySalesAutomation(
  id: string,
): Promise<ApiResult<SalesAutomationStatus>> {
  return apiGet(`opportunities/${id}/sales-automation`);
}

/** CD-85 — บริษัทเป้าหมาย (high → low, oldest first). */
export async function getTargetAccounts(options?: {
  search?: string;
  status?: string;
  priority?: string;
  view?: "mine" | "unassigned";
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<TargetAccountRow>>> {
  const params = new URLSearchParams();
  if (options?.search) params.set("search", options.search);
  if (options?.status) params.set("status", options.status);
  if (options?.priority) params.set("priority", options.priority);
  if (options?.view) params.set("view", options.view);
  params.set("page", String(options?.page ?? 1));
  params.set("page_size", String(options?.page_size ?? 50));
  return apiGet(`target-accounts?${params.toString()}`);
}

export async function getOpportunities(options?: {
  search?: string;
  stage?: string;
  open?: boolean;
  customer_id?: string;
  view?: "mine";
  /** CD-65 — `overdue` = นัดติดตามเลยกำหนด, `stale` = ถูกแจ้งว่าเงียบ. */
  follow_up?: "overdue" | "stale";
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<OpportunityRow>>> {
  const params = new URLSearchParams();
  if (options?.search) params.set("search", options.search);
  if (options?.stage) params.set("stage", options.stage);
  if (options?.open) params.set("open", "true");
  if (options?.customer_id) params.set("customer_id", options.customer_id);
  if (options?.view) params.set("view", options.view);
  if (options?.follow_up) params.set("follow_up", options.follow_up);
  params.set("page", String(options?.page ?? 1));
  params.set("page_size", String(options?.page_size ?? 50));
  return apiGet(`opportunities?${params.toString()}`);
}

export async function getOpportunity(
  id: string,
): Promise<ApiResult<OpportunityDetail>> {
  return apiGet(`opportunities/${id}`);
}

/** CD-65 กิจกรรมและนัดติดตาม — ใหม่สุดก่อน. */
export async function getOpportunityActivities(
  id: string,
): Promise<ApiResult<OpportunityActivity[]>> {
  return apiGet(`opportunities/${id}/activities`);
}

/** CD-79 — the deal's negotiation rounds and the standards the form offers. */
export async function getNegotiations(
  id: string,
): Promise<
  ApiResult<{ standards: TradeTermStandard[]; rounds: NegotiationRound[] }>
> {
  return apiGet(`opportunities/${id}/negotiations`);
}

/** CD-78 — numbers held for the deal in Reserve-phone. */
export async function getPhoneReservations(
  id: string,
): Promise<ApiResult<PhoneReservationsView>> {
  return apiGet(`opportunities/${id}/phone-numbers`);
}

/** CD-84 — the deal's handover and the checklist its form shows. */
export async function getDealHandover(
  id: string,
): Promise<ApiResult<DealHandoverView>> {
  return apiGet(`opportunities/${id}/handover`);
}

/** CD-84 — the handover inbox: sent to my team, or sent by me. */
export async function getHandovers(options?: {
  box?: "incoming" | "sent";
  status?: string;
}): Promise<ApiResult<SalesHandover[]>> {
  const params = new URLSearchParams();
  if (options?.box) params.set("box", options.box);
  if (options?.status) params.set("status", options.status);
  return apiGet(`handovers?${params.toString()}`);
}

export async function getHandover(
  id: string,
): Promise<ApiResult<SalesHandover>> {
  return apiGet(`handovers/${id}`);
}

export async function getLostReasons(): Promise<
  ApiResult<OpportunityLostReason[]>
> {
  return apiGet(`opportunities/lost-reasons`);
}

/** ใบเสนอราคา (CD-76) — ต้นทุน/margin ถูกปกปิดที่ API สำหรับผู้ไม่มีสิทธิ์. */
export async function getQuotations(options?: {
  opportunity_id?: string;
  customer_id?: string;
  status?: QuotationStatus;
  search?: string;
  /** ซ่อนฉบับที่ถูกเวอร์ชันใหม่แทนแล้ว. */
  current?: boolean;
  view?: "mine";
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<QuotationRow>>> {
  const params = new URLSearchParams();
  if (options?.opportunity_id)
    params.set("opportunity_id", options.opportunity_id);
  if (options?.customer_id) params.set("customer_id", options.customer_id);
  if (options?.status) params.set("status", options.status);
  if (options?.search) params.set("search", options.search);
  if (options?.current) params.set("current", "true");
  if (options?.view) params.set("view", options.view);
  params.set("page", String(options?.page ?? 1));
  params.set("page_size", String(options?.page_size ?? 50));
  return apiGet(`quotations?${params.toString()}`);
}

export async function getQuotation(
  id: string,
): Promise<ApiResult<QuotationDetail>> {
  return apiGet(`quotations/${id}`);
}

/** ฉบับส่งลูกค้า — หัวกระดาษ + ผู้ซื้อ + รายการ, ไม่มีต้นทุน/margin. */
export async function getQuotationPrint(
  id: string,
): Promise<ApiResult<QuotationPrintView>> {
  return apiGet(`quotations/${id}/print`);
}

/** ใบสั่งขาย (CD-77 โครงระยะ 1). */
export async function getSaleOrders(options?: {
  opportunity_id?: string;
  customer_id?: string;
  status?: SaleOrderStatus;
  /** CD-88 — กรองตามสถานะส่ง SAP. */
  erp_status?: ErpSyncStatus;
  /** เลขใบสั่งขาย / เลขใบของ SAP / รหัสหรือชื่อลูกค้า / รหัสโอกาสการขาย. */
  search?: string;
  view?: "mine";
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<SaleOrderRow>>> {
  const params = new URLSearchParams();
  if (options?.opportunity_id)
    params.set("opportunity_id", options.opportunity_id);
  if (options?.customer_id) params.set("customer_id", options.customer_id);
  if (options?.status) params.set("status", options.status);
  if (options?.erp_status) params.set("erp_status", options.erp_status);
  if (options?.search) params.set("search", options.search);
  if (options?.view) params.set("view", options.view);
  params.set("page", String(options?.page ?? 1));
  params.set("page_size", String(options?.page_size ?? 50));
  return apiGet(`sale-orders?${params.toString()}`);
}

const salesApi = {
  getLeads,
  getLead,
  getTargetAccounts,
  getOpportunities,
  getOpportunity,
  getLostReasons,
  getQuotations,
  getQuotation,
  getSaleOrders,
};
export default salesApi;

/** CD-74 — ยอดต่อขั้นของทุกแถวที่ตรงตัวกรอง (ไม่แบ่งหน้า). */
export interface OpportunityStageSummary {
  stage: string;
  count: number;
  amount: number;
  /** null สำหรับขั้นที่ปิดแล้ว (ชนะ/แพ้). */
  weighted_amount: number | null;
}

export async function getOpportunityStageSummary(options?: {
  search?: string;
  stage?: string;
  view?: "mine";
  follow_up?: "overdue" | "stale";
}): Promise<ApiResult<OpportunityStageSummary[]>> {
  const params = new URLSearchParams();
  if (options?.search) params.set("search", options.search);
  if (options?.stage) params.set("stage", options.stage);
  if (options?.view) params.set("view", options.view);
  if (options?.follow_up) params.set("follow_up", options.follow_up);
  const query = params.toString();
  return apiGet(`opportunities/summary${query ? `?${query}` : ""}`);
}

/** CD-199 — the deal's margin (cost and margin masked by permission). */
export async function getDealMargin(
  opportunityId: string,
): Promise<ApiResult<import("../types").DealMargin>> {
  return apiGet(`opportunities/${opportunityId}/margin`);
}
