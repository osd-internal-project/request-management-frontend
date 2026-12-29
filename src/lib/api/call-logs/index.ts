import { apiGet } from "../core";
import type { CallLogDetail, CallLogList, CoordinationOptions } from "./types";

export const getCallLogs = (query: URLSearchParams) =>
  apiGet<CallLogList>(`/call-logs?${query}`);

export const getCallLog = (id: string) =>
  apiGet<CallLogDetail>(`/call-logs/${encodeURIComponent(id)}`);

export const getCoordinationOptions = () =>
  apiGet<CoordinationOptions>("/coordination/form-options");
