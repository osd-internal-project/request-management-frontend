import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { RecordForm } from "@/components/coordination/record-form";
import { LoadError } from "@/components/coordination/load-error";
import { getCoordinationOptions } from "@/lib/api/call-logs";
import { getTicketAssignees } from "@/lib/api/tickets";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** บันทึก Call log (`calllog.manage`). */
export default async function NewCallLogPage() {
  const session = await getSession();
  if (!can(session, "calllog.manage")) redirect(ROUTES.callLogs);

  const canOpenTicket = can(session, "ticket.create");
  const [options, assignees] = await Promise.all([
    getCoordinationOptions(),
    canOpenTicket ? getTicketAssignees() : null,
  ]);
  const company = session?.companies.find(
    (each) => each.id === session.active_company_id,
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={messages.callLogs.newTitle}
        subtitle={company && messages.callLogs.inCompany(company.name)}
      />
      {options.ok && assignees?.ok !== false ? (
        <RecordForm
          options={options.data}
          assignees={assignees?.data ?? null}
          canReadTickets={can(session, "ticket.read")}
          canSearchCustomers={can(session, "crm.customer.read")}
        />
      ) : (
        <LoadError
          title={messages.common.loadError}
          detail={
            (!options.ok ? options : assignees?.ok === false ? assignees : null)
              ?.error.message
          }
        />
      )}
    </div>
  );
}
