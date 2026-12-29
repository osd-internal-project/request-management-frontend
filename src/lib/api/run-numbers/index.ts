/**
 * Run number API (REQ-02)
 * Service: run-number-service — `/admin/run-numbers/*`
 */

import { adminApi, type ClientResult } from "../client";

/** รายชื่อและชื่อไทยมาจาก backend (`RUN_NUMBER_GROUPS`) — หน้าจอไม่เขียนซ้ำ. */
export type RunNumberDocType = string;

export type RunNumberReset = "none" | "yearly" | "monthly" | "daily";

export interface RunNumberSetting {
  id: string;
  companyId: string;
  docType: RunNumberDocType;
  /** `*` = ใช้กับทุกขอบเขตของชนิดเอกสารนี้ */
  scopeKey: string;
  pattern: string;
  seqPadding: number;
  startNumber: number;
  resetPeriod: RunNumberReset;
  active: boolean;
}

export interface RunNumberFormat {
  pattern: string;
  seqPadding: number;
  startNumber: number;
  resetPeriod: RunNumberReset;
  /** `setting` = มีคนตั้งไว้ · `default` = ค่าเริ่มต้นของระบบ */
  source: "setting" | "default";
}

export interface RunNumberCatalogRow {
  docType: RunNumberDocType;
  scopeKey: string;
  /** `null` = ยังไม่มีแถว บันทึกครั้งแรกคือสร้าง */
  settingId: string | null;
  /** `null` = ยังไม่ตั้ง (เลขไฟล์เท่านั้น) */
  format: RunNumberFormat | null;
  issuedThisPeriod: boolean;
}

export interface RunNumberCatalogEntry extends RunNumberCatalogRow {
  label: string;
  overrides: RunNumberCatalogRow[];
}

export interface RunNumberCatalogGroup {
  code: string;
  label: string;
  entries: RunNumberCatalogEntry[];
}

/** `GET /admin/run-numbers/catalog` — ทุกกลุ่มที่ใช้เลขรัน. */
export interface RunNumberCatalog {
  /** แท็บบนหน้าตั้งค่า */
  areas: { code: string; label: string; groups: RunNumberCatalogGroup[] }[];
  /** เลข default ที่ออกตอนระบบเลขรันล่มใน 7 วันล่าสุด */
  outage: { count: number; latest: { number: string; at: string }[] };
  /** แถวที่บันทึกไว้แต่ไม่มีจุดไหนใช้ */
  unused: RunNumberSetting[];
}

export interface RunNumberToken {
  token: string;
  label: string;
  sample: string;
}

export interface RunNumberPreview {
  number: string;
  seq: number;
  pattern: string;
  periodKey: string;
}

export interface RunNumberPayload {
  doc_type: RunNumberDocType;
  scope_key?: string;
  pattern: string;
  seq_padding?: number;
  start_number?: number;
  reset_period?: RunNumberReset;
  active?: boolean;
}

export interface RunNumberPreviewPayload {
  doc_type: RunNumberDocType;
  scope_key?: string;
  pattern?: string;
  seq_padding?: number;
  start_number?: number;
  reset_period?: RunNumberReset;
}

/** ทุกรูปแบบของบริษัทที่ใช้งานอยู่ รวมที่ปิดไว้. */
export async function listRunNumbers(): Promise<
  ClientResult<RunNumberSetting[]>
> {
  return adminApi<RunNumberSetting[]>("run-numbers");
}

/** ตัวแปรที่ชนิดเอกสารนี้ใช้ได้ — หน้าจอไม่ฝังรายการเอง. */
export async function listRunNumberTokens(
  docType: RunNumberDocType,
): Promise<ClientResult<RunNumberToken[]>> {
  return adminApi<RunNumberToken[]>(`run-numbers/tokens?doc_type=${docType}`);
}

/** ตัวอย่างเลขของรูปแบบที่ยังไม่บันทึก คำนวณฝั่ง server. */
export async function previewRunNumber(
  payload: RunNumberPreviewPayload,
): Promise<ClientResult<RunNumberPreview>> {
  return adminApi<RunNumberPreview>("run-numbers/preview", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function createRunNumber(
  payload: RunNumberPayload,
): Promise<ClientResult<RunNumberSetting>> {
  return adminApi<RunNumberSetting>("run-numbers", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateRunNumber(
  id: string,
  payload: Partial<RunNumberPayload>,
): Promise<ClientResult<RunNumberSetting>> {
  return adminApi<RunNumberSetting>(`run-numbers/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function deleteRunNumber(id: string): Promise<ClientResult<void>> {
  return adminApi<void>(`run-numbers/${id}`, { method: "DELETE" });
}

const runNumbersApi = {
  listRunNumbers,
  listRunNumberTokens,
  previewRunNumber,
  createRunNumber,
  updateRunNumber,
  deleteRunNumber,
};

export default runNumbersApi;
