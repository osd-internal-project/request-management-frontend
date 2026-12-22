/**
 * Requests API
 * 
 * Database: requests
 * Services: core-service
 */

import { apiGet, type ApiResult } from "../core";
import {
  type Paginated,
  type RequestDetail,
  type RequestRow,
  type RequestTree,
  type RequestType,
} from "../types";

/**
 * Get requests with filtering.
 *
 * `view` narrows what the caller may already see; it can never widen it —
 * `AccessService` decides that once, on the backend (SCOPE-02).
 */
export async function getRequests(options?: {
  /** Omit for everything visible, the four tabs' union plus groups I lead. */
  view?:
    | "involved"
    | "created"
    | "incoming"
    | "approver"
    | "awaiting"
    | "led"
    /** 17 ธ.ค. 2569 — waiting in the queue of a team I am in or head. */
    | "team_pool";
  status?: string;
  type_code?: string;
  q?: string;
  overdue?: boolean;
  /** เฉพาะงานที่ยังไม่จบ — ตัด ปิดเรื่อง/ยกเลิก/ไม่อนุมัติ ออก. */
  open?: boolean;
  /** REQ-06 / C360 — คำขอที่อ้างเอนทิตีต้นทาง เช่น ref_type=customer. */
  ref_type?: string;
  ref_id?: string;
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<RequestRow>>> {
  const params = new URLSearchParams();
  if (options?.view) params.set("view", options.view);
  if (options?.status) params.set("status", options.status);
  if (options?.ref_type) params.set("ref_type", options.ref_type);
  if (options?.ref_id) params.set("ref_id", options.ref_id);
  if (options?.type_code) params.set("type_code", options.type_code);
  if (options?.q) params.set("q", options.q);
  if (options?.overdue) params.set("overdue", "true");
  if (options?.open) params.set("open", "true");
  params.set("page", String(options?.page ?? 1));
  params.set("page_size", String(options?.page_size ?? 50));
  return apiGet<Paginated<RequestRow>>(`/requests?${params.toString()}`);
}

/**
 * The four tabs of "งานค้างของฉัน", and the "งานทั้งหมด" screen.
 *
 * One helper each rather than callers passing `view` themselves: the tab a
 * page opens and the count it prints have to come from the same query, and a
 * literal repeated at two call sites is how those two drift apart.
 */
export const myWorkViews = {
  /** ทั้งหมด — everything I raised, received, carry, or may approve. */
  involved: (pageSize = 100) =>
    getRequests({ view: "involved", page_size: pageSize }),
  /** สร้าง — raised by me. */
  created: (pageSize = 100) =>
    getRequests({ view: "created", page_size: pageSize }),
  /** รับเรื่อง — handed to me, whatever became of it. */
  incoming: (pageSize = 100) =>
    getRequests({ view: "incoming", page_size: pageSize }),
  /** อนุมัติ — every request naming me anywhere in its approval route. */
  approver: (pageSize = 100) =>
    getRequests({ view: "approver", page_size: pageSize }),
  /**
   * The badge on that tab: the subset actually waiting on my decision.
   *
   * One row is fetched, not none — the count lives in the envelope's `total`,
   * and asking for `page_size: 0` would be a page of nothing with a total the
   * server still had to compute.
   */
  awaiting: () => getRequests({ view: "awaiting", page_size: 1 }),
  /** รอทีมรับ — sent to a team I am in or head, nobody named yet (17 ธ.ค. 2569). */
  teamPool: (pageSize = 100) =>
    getRequests({ view: "team_pool", page_size: pageSize }),
};

/**
 * งานทั้งหมด — every request this person may open: their own, the groups they
 * head with subtrees, and the groups a scope grant reaches.
 */
export async function getLedRequests(options?: {
  status?: string;
  type_code?: string;
  q?: string;
  overdue?: boolean;
  page?: number;
  page_size?: number;
}): Promise<ApiResult<Paginated<RequestRow>>> {
  return getRequests({ ...options, view: "led" });
}

/**
 * H2.2 ข้อ 4 — this request, everything spawned under it, and its parent.
 *
 * Its own call rather than part of the detail read: the panel is one query
 * against an index, and a request with no children should not pay to find that
 * out inside the query that fetches the form, the documents and the chain.
 */
export async function getRequestTree(
  requestId: string,
): Promise<ApiResult<RequestTree>> {
  return apiGet<RequestTree>(`/requests/${requestId}/tree`);
}

/** Get a single request by ID */
export async function getRequest(
  requestId: string,
): Promise<ApiResult<RequestDetail>> {
  return apiGet<RequestDetail>(`/requests/${requestId}`);
}

/** Types the viewer may raise; with a parent, its sub-request checklist is added regardless of group. */
export async function getRequestTypes(
  parentRequestId?: string,
): Promise<ApiResult<RequestType[]>> {
  return apiGet<RequestType[]>(
    parentRequestId
      ? `/request-types?parent=${encodeURIComponent(parentRequestId)}`
      : "/request-types",
  );
}

/** Grouped for `import requestsApi from …` at call sites. */
const requestsApi = {
  getRequests,
  getLedRequests,
  myWorkViews,
  getRequest,
  getRequestTree,
  getRequestTypes,
};

export default requestsApi;
