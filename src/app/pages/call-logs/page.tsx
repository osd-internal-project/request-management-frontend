import { redirect } from "next/navigation";
import { CallLogListView } from "@/components/coordination/call-log-list";
import {
  callLogQuery,
  readCallLogParams,
} from "@/components/coordination/call-log-query";
import { LoadError } from "@/components/coordination/load-error";
import { getCoordinationOptions, getCallLogs } from "@/lib/api/call-logs";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** Call log — ของฉันที่ยังค้าง และทั้งหมดที่เห็นได้ (`calllog.read`). */
export default async function CallLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!can(session, "calllog.read")) redirect(HOME_PATH);

  const params = readCallLogParams(await searchParams);
  const [list, options] = await Promise.all([
    getCallLogs(callLogQuery(params)),
    getCoordinationOptions(),
  ]);
  if (!list.ok || !options.ok) {
    return (
      <LoadError
        title={messages.callLogs.loadFailed}
        detail={(!list.ok ? list : options.ok ? null : options)?.error.message}
      />
    );
  }

  return (
    <CallLogListView
      params={params}
      list={list.data}
      options={options.data}
      asOf={new Date().toISOString()}
      canRecord={can(session, "calllog.manage")}
      canExport={can(session, "coordination.export")}
    />
  );
}
