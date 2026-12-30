import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { LoadError } from "@/components/coordination/load-error";
import { RecordForm } from "@/components/coordination/record-form";
import { getCoordinationOptions } from "@/lib/api/call-logs";
import { getTicketAssignees } from "@/lib/api/tickets";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** สร้าง Ticket โดยไม่ผ่าน Call log (`ticket.create`). */
export default async function NewTicketPage() {
  const session = await getSession();
  if (!can(session, "ticket.create")) redirect(ROUTES.tickets);

  const [options, assignees] = await Promise.all([
    getCoordinationOptions(),
    getTicketAssignees(),
  ]);
  const company = session?.companies.find(
    (each) => each.id === session.active_company_id,
  );
  const failed = !options.ok ? options : assignees.ok ? null : assignees;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={messages.tickets.newTitle}
        subtitle={company && messages.callLogs.inCompany(company.name)}
      />
      {options.ok && assignees.ok ? (
        <RecordForm
          direct
          options={options.data}
          assignees={assignees.data}
          canSearchCustomers={can(session, "crm.customer.read")}
          canReadTickets={can(session, "ticket.read")}
        />
      ) : (
        <LoadError
          title={messages.common.loadError}
          detail={failed?.error.message}
        />
      )}
    </div>
  );
}
