import { apiGet } from "../core";
import type { CallLogDetail, CallLogFormOptions, CallLogList } from "./types";

export const getCallLogs = (query: URLSearchParams) =>
  apiGet<CallLogList>(`/call-logs?${query}`);

export const getCallLog = (id: string) =>
  apiGet<CallLogDetail>(`/call-logs/${encodeURIComponent(id)}`);

export const getCallLogFormOptions = () =>
  apiGet<CallLogFormOptions>("/coordination/form-options");
