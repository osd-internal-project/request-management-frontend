import { appApi, renewSession, type ClientResult } from "@/lib/api/client";
import type { CallLogDetail } from "@/lib/api/call-logs/types";
import type { TicketDetail } from "@/lib/api/tickets/types";
import { messages } from "@/lib/messages";
import { SESSION_EXPIRED_PATH } from "@/lib/routes";

type Method = "POST" | "PATCH" | "DELETE";

function write<T>(path: string, method: Method, body?: object) {
  return appApi<T>(path, {
    method,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

/** Every write answers with the record as it now stands. */
export const writeCallLog = (
  path: string,
  method: Method,
  body?: object,
): Promise<ClientResult<CallLogDetail>> =>
  write<CallLogDetail>(`call-logs${path}`, method, body);

export const writeTicket = <T = TicketDetail>(
  path: string,
  method: Method,
  body?: object,
): Promise<ClientResult<T>> => write<T>(`tickets${path}`, method, body);

function upload<T>(
  base: string,
  files: readonly File[],
  fields: Record<string, string> = {},
) {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.append(name, value);
  for (const file of files) body.append("files", file);
  return appApi<T>(`${base}/attachments`, { method: "POST", body });
}

export const uploadCallLogFiles = (id: string, files: readonly File[]) =>
  upload<CallLogDetail>(`call-logs/${id}`, files);

export const uploadTicketFiles = (
  id: string,
  files: readonly File[],
  purpose: "request" | "result" | "closing",
  workLogId?: string,
) =>
  upload<TicketDetail>(`tickets/${id}`, files, {
    purpose,
    ...(workLogId ? { work_log_id: workLogId } : {}),
  });

/**
 * Saves a CSV, or says why there is none. A plain link would open the error
 * (more than 10,000 rows, no permission) as a page of JSON.
 */
export async function downloadCsv(path: string): Promise<string | null> {
  const read = () => fetch(`/api/app/${path}`).catch(() => null);
  let response = await read();
  // Signed in too long ago: renew once, as every other call does.
  if (response?.status === 401) {
    const outcome = await renewSession();
    if (outcome === "renewed") response = await read();
    else if (outcome === "expired") {
      window.location.href = SESSION_EXPIRED_PATH;
      return messages.login.errors.session_expired;
    }
  }
  if (!response?.ok) {
    const error = (await response?.json().catch(() => null)) as {
      message?: string;
    } | null;
    return error?.message ?? messages.common.loadError;
  }
  const named = /filename\*=UTF-8''([^;]+)/.exec(
    response.headers.get("content-disposition") ?? "",
  );
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = named ? decodeURIComponent(named[1]) : "export.csv";
  link.click();
  URL.revokeObjectURL(url);
  return null;
}
