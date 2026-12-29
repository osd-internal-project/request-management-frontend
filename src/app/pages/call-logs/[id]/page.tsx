import { notFound, redirect } from "next/navigation";
import { CallLogDetailView } from "@/components/coordination/call-log-detail";
import { LoadError } from "@/components/coordination/load-error";
import { getCallLog, getCoordinationOptions } from "@/lib/api/call-logs";
import { getTicketAssignees } from "@/lib/api/tickets";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** หนึ่ง Call log. ไม่มีหรือไม่มีสิทธิ์เห็นได้หน้า 404 เหมือนกัน. */
export default async function CallLogPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!can(session, "calllog.read")) redirect(HOME_PATH);

  const { id } = await params;
  const [callLog, options, assignees] = await Promise.all([
    getCallLog(id),
    getCoordinationOptions(),
    can(session, "ticket.create") ? getTicketAssignees() : null,
  ]);
  if (!callLog.ok && callLog.error.code === "NOT_FOUND") notFound();
  if (!callLog.ok || !options.ok) {
    return (
      <LoadError
        title={messages.common.loadError}
        detail={
          (!callLog.ok ? callLog : options.ok ? null : options)?.error.message
        }
      />
    );
  }

  return (
    <CallLogDetailView
      // A notification can lead from one Call log straight to another.
      key={id}
      initial={callLog.data}
      options={options.data}
      // Without the list of who can take it, opening a Ticket is not offered.
      assignees={assignees?.ok ? assignees.data : null}
      companyName={
        session?.companies.find((each) => each.id === session.active_company_id)
          ?.name ?? ""
      }
      canOpenCustomer={can(session, "crm.customer.read")}
      canOpenContract={can(session, "legal.contract.read")}
    />
  );
}
