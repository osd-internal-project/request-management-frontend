/**
 * Reports API
 *
 * Services: core-service
 */
import { apiGet, type ApiResult } from "../core";

/** One row of REQ-09 — a step position within a request type. */
export interface BottleneckRow {
  type_code: string;
  step_no: number;
  approver_role: string;
  approver_user_id: string | null;
  decided_count: number;
  pending_count: number;
  mean_hours: number | null;
  max_hours: number | null;
}

export function getBottleneck(options?: {
  type_code?: string;
  from?: string;
  to?: string;
}): Promise<ApiResult<BottleneckRow[]>> {
  const params = new URLSearchParams();
  if (options?.type_code) params.set("type_code", options.type_code);
  if (options?.from) params.set("from", options.from);
  if (options?.to) params.set("to", options.to);

  const query = params.toString();
  return apiGet<BottleneckRow[]>(
    `/reports/request-bottleneck${query ? `?${query}` : ""}`,
  );
}

/** CD-50 — one group's SLA figures; see `SlaComplianceService` for the three populations. */
export interface SlaComplianceRow {
  key: string | null;
  label: string;
  finished: number;
  on_time: number;
  late: number;
  /** null = nothing finished in the period (not 0%). */
  compliance_pct: number | null;
  /** Open now and past due. null on month rows. */
  open_overdue: number | null;
  open_on_track: number | null;
  responses: number;
  responses_on_time: number;
  response_pct: number | null;
}

export type SlaGroupBy = "team" | "type" | "month";

export interface SlaComplianceReport {
  from: string;
  to: string;
  group_by: SlaGroupBy;
  totals: SlaComplianceRow;
  rows: SlaComplianceRow[];
}

/** CD-50 — `from`/`to` are `YYYY-MM-DD`, whole Bangkok days, both ends included. */
export function getSlaCompliance(options: {
  group_by?: string;
  type_code?: string;
  from?: string;
  to?: string;
}): Promise<ApiResult<SlaComplianceReport>> {
  const params = new URLSearchParams();
  if (options.group_by) params.set("group_by", options.group_by);
  if (options.type_code) params.set("type_code", options.type_code);
  if (options.from) params.set("from", `${options.from}T00:00:00+07:00`);
  if (options.to) params.set("to", `${options.to}T23:59:59.999+07:00`);

  const query = params.toString();
  return apiGet<SlaComplianceReport>(
    `/reports/sla-compliance${query ? `?${query}` : ""}`,
  );
}

/** CD-83 — ตัวเลขชุดเดียวกันใช้ทั้งยอดรวมและรายบุคคล. */
export interface SalesFigures {
  sales_amount: number;
  sale_order_count: number;
  won_count: number;
  won_amount: number;
  lost_count: number;
  lost_amount: number;
  /** 0–100; null = ยังไม่มีดีลปิดในช่วง (ไม่ใช่ 0%). */
  win_rate: number | null;
  /** ค้างใน pipeline ตอนนี้ — ไม่ขึ้นกับช่วงที่เลือก. */
  open_count: number;
  open_amount: number;
}

export interface SalesReport {
  period: { from: string; to: string };
  totals: SalesFigures;
  lost_reasons: {
    code: string | null;
    name: string;
    count: number;
    amount: number;
  }[];
  by_owner: (SalesFigures & { owner_user_id: string; owner_name: string })[];
}

/** CD-83 รายงานยอดขาย — `from`/`to` เป็นวันที่ `YYYY-MM-DD` ตามเวลาไทย นับรวมทั้งสองปลาย. */
export function getSalesReport(options?: {
  from?: string;
  to?: string;
}): Promise<ApiResult<SalesReport>> {
  const params = new URLSearchParams();
  if (options?.from) params.set("from", options.from);
  if (options?.to) params.set("to", options.to);

  const query = params.toString();
  return apiGet<SalesReport>(
    `/opportunities/report${query ? `?${query}` : ""}`,
  );
}

/** CD-73 — `view`: `team` = ทุกอย่างที่เห็นได้, `mine` = ที่ตัวเองเป็นเจ้าของ. */
export interface CrmDashboard {
  view: "mine" | "team";
  /** ต้นเดือนนี้ตามเวลาไทย — ฐานของตัวเลข "เดือนนี้". */
  month_from: string;
  /** null = ไม่มีสิทธิ์ดูทะเบียนลูกค้า (ไม่ใช่ 0 ราย). */
  customers: { active: number; new_this_month: number } | null;
  leads: {
    open: number;
    new_this_month: number;
    by_status: { code: string; name: string; color: string; count: number }[];
  };
  opportunities: {
    open_count: number;
    open_amount: number;
    weighted_amount: number;
    stale_count: number;
    won_this_month: { count: number; amount: number };
    by_stage: {
      stage: string;
      count: number;
      amount: number;
      weighted_amount: number;
    }[];
  };
  activities: {
    overdue: number;
    due_soon: number;
    completed_this_month: number;
  };
}

export function getCrmDashboard(options?: {
  view?: string;
}): Promise<ApiResult<CrmDashboard>> {
  const view = options?.view === "mine" ? "?view=mine" : "";
  return apiGet<CrmDashboard>(`/opportunities/dashboard${view}`);
}

/** APV-06 (CD-45) — ตัดสินในฐานะอะไร. */
export type DecisionBasis = "chain" | "delegate" | "scope_grant";

export interface DecisionLogRow {
  step_id: string;
  case_id: string;
  decided_at: string | null;
  request_id: string | null;
  request_no: string | null;
  type_code: string | null;
  subject_type: string;
  amount: number | null;
  currency: string | null;
  step_no: number;
  approver_role: string;
  approver_name: string | null;
  decided_by_name: string | null;
  basis: DecisionBasis;
  decision: "approve" | "reject" | "return" | null;
  note: string | null;
  case_status: string;
  matrix_version: number | null;
  snapshot_version: number;
  snapshot_hash: string;
}

import {
  decisionLogQuery,
  type DecisionLogFilters,
} from "./decision-log-query";

export { decisionLogQuery, type DecisionLogFilters };

export function getDecisionLog(filters: DecisionLogFilters): Promise<
  ApiResult<{
    data: DecisionLogRow[];
    total: number;
    page: number;
    page_size: number;
    period: { from: string; to: string };
  }>
> {
  const params = new URLSearchParams(decisionLogQuery(filters));
  params.set("page", filters.page ?? "1");
  params.set("page_size", "50");
  return apiGet(`/approvals/decisions?${params.toString()}`);
}

/* ── แดชบอร์ดงานขายบน Lead (`GET /lead-dashboards/*`) ───────────────────── */

/** `unassigned` = กองกลาง; `name` เป็น null เฉพาะกองกลาง. */
export interface LeadDashOwner {
  id: string;
  name: string | null;
}

/** ชุดสถานะ Lead ของบริษัท — หน้าจอแสดงชื่อและสีจากตรงนี้ ไม่เขียนตายตัว. */
export interface LeadDashStatus {
  code: string;
  name: string;
  color: string;
  kind: "open" | "won" | "lost";
}

export interface LeadDashKpis {
  activity_30: number;
  activity_prev_30: number;
  activity_change_pct: number | null;
  meetings_30: number;
  total_leads: number;
  active_customers: number;
  pipeline_count: number;
  pipeline_value: number;
  pipeline_weighted: number;
  won: number;
  lost: number;
  win_rate: number | null;
  urgent_follow_up: number;
  never_contacted_new: number;
  event_leads: number;
  event_opportunities: number;
  event_conversion: number | null;
}

export interface LeadDashWeek {
  week_start: string;
  call: number;
  meeting: number;
  email: number;
  other: number;
  total: number;
}

export type LeadDashActivityStatus = "pending" | "completed" | "overdue";

export interface LeadDashActivity {
  id: string;
  lead_id: string;
  lead_code: string | null;
  lead_name: string;
  owner_id: string;
  owner_name: string | null;
  lead_status: string;
  type: string;
  subject: string;
  outcome: string | null;
  status: LeadDashActivityStatus;
  /** วันนัด ถ้าไม่มีก็เวลาที่ลงบันทึก. */
  date: string;
  logged_at: string;
  /** ช่วงที่แคบที่สุด (7/15/30/60 วัน) ที่กิจกรรมตกอยู่. */
  window: number;
}

export interface LeadDashVisitPeriod {
  days: number;
  done: number;
  customers: number;
  prev_done: number;
  change_pct: number | null;
  upcoming: number;
  active_no_visit: number;
}

export interface LeadDashEventLead {
  id: string;
  lead_code: string | null;
  name: string;
  status: string;
  activity_count: number;
  probability: number;
}

export interface LeadDashPipelineRow {
  id: string;
  lead_code: string | null;
  name: string;
  owner_name: string | null;
  status: string;
  probability: number;
  value: number;
  activity_count: number;
  last_activity_at: string | null;
  days_since_contact: number;
  next_action: string | null;
  next_action_at: string | null;
  last_subject: string | null;
}

export interface LeadDashPerformanceRow {
  owner_id: string;
  owner_name: string | null;
  leads: number;
  activity_30: number;
  activity_total: number;
  meetings: number;
  active: number;
  proposal_plus: number;
  won: number;
  lost: number;
  follow_up: number;
  last_activity_at: string | null;
}

export interface LeadDashFollowUpRow {
  id: string;
  lead_code: string | null;
  name: string;
  owner_name: string | null;
  status: string;
  days_since_contact: number;
  last_activity_at: string | null;
  last_subject: string | null;
  last_notes: string | null;
  next_action: string | null;
  next_action_at: string | null;
}

interface LeadDashBase {
  as_of: string;
  owner_id: string | null;
  owners: LeadDashOwner[];
  statuses: LeadDashStatus[];
}

export interface LeadExecutiveDashboard extends LeadDashBase {
  follow_up_days: number;
  kpis: LeadDashKpis;
  weekly_activity: LeadDashWeek[];
  status_counts: { status: string; count: number }[];
  event_leads: LeadDashEventLead[];
}

export interface LeadSalesOverview extends LeadExecutiveDashboard {
  visits: {
    windows: number[];
    periods: LeadDashVisitPeriod[];
    by_owner: {
      owner_id: string;
      owner_name: string | null;
      periods: LeadDashVisitPeriod[];
    }[];
    upcoming: LeadDashActivity[];
    recent: LeadDashActivity[];
  };
  performance: LeadDashPerformanceRow[];
  pipeline: LeadDashPipelineRow[];
}

export interface LeadFollowUpCenter extends LeadDashBase {
  follow_up_days: number;
  period: { from: string; to: string } | null;
  overdue_activities_total: number;
  activity_tracker: LeadDashActivity[];
  latest_activities: LeadDashActivity[];
  follow_ups: LeadDashFollowUpRow[];
}

export interface LeadWeeklySummary extends LeadDashBase {
  period: { from: string; to: string } | null;
  activity_tracker: LeadDashActivity[];
}

export interface LeadDashQuery {
  owner_id?: string;
  from?: string;
  to?: string;
}

function leadDashQuery(options?: LeadDashQuery): string {
  const params = new URLSearchParams();
  if (options?.owner_id) params.set("owner_id", options.owner_id);
  if (options?.from && options?.to) {
    params.set("from", options.from);
    params.set("to", options.to);
  }
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function getLeadExecutiveDashboard(
  options?: LeadDashQuery,
): Promise<ApiResult<LeadExecutiveDashboard>> {
  return apiGet(`/lead-dashboards/executive${leadDashQuery(options)}`);
}

export function getLeadSalesOverview(
  options?: LeadDashQuery,
): Promise<ApiResult<LeadSalesOverview>> {
  return apiGet(`/lead-dashboards/sales-overview${leadDashQuery(options)}`);
}

export function getLeadFollowUpCenter(
  options?: LeadDashQuery,
): Promise<ApiResult<LeadFollowUpCenter>> {
  return apiGet(`/lead-dashboards/follow-up${leadDashQuery(options)}`);
}

export function getLeadWeeklySummary(
  options?: LeadDashQuery,
): Promise<ApiResult<LeadWeeklySummary>> {
  return apiGet(`/lead-dashboards/weekly-summary${leadDashQuery(options)}`);
}
