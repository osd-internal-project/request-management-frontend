import { appApi, type ClientResult } from "@/lib/api/client";
import type { CallLogDetail } from "@/lib/api/call-logs/types";

/** Every write answers with the record as it now stands. */
export function writeCallLog(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: object,
): Promise<ClientResult<CallLogDetail>> {
  return appApi<CallLogDetail>(`call-logs${path}`, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

export function uploadCallLogFiles(id: string, files: readonly File[]) {
  const body = new FormData();
  for (const file of files) body.append("files", file);
  return appApi<CallLogDetail>(`call-logs/${id}/attachments`, {
    method: "POST",
    body,
  });
}
