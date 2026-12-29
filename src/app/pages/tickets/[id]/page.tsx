import { notFound, redirect } from "next/navigation";
import { LoadError } from "@/components/coordination/load-error";
import { TicketDetailView } from "@/components/coordination/ticket-detail";
import { getCoordinationOptions } from "@/lib/api/call-logs";
import { getTicket, getTicketAssignees } from "@/lib/api/tickets";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** หนึ่ง Ticket. ไม่มีหรือไม่มีสิทธิ์เห็นได้หน้า 404 เหมือนกัน. */
export default async function TicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!can(session, "ticket.read")) redirect(HOME_PATH);

  const { id } = await params;
  const [ticket, options, assignees] = await Promise.all([
    getTicket(id),
    getCoordinationOptions(),
    getTicketAssignees(),
  ]);
  if (!ticket.ok && ticket.error.code === "NOT_FOUND") notFound();
  if (!ticket.ok || !options.ok || !assignees.ok) {
    const failed = [ticket, options, assignees].find((each) => !each.ok);
    return (
      <LoadError
        title={messages.common.loadError}
        detail={failed?.ok === false ? failed.error.message : undefined}
      />
    );
  }

  return (
    <TicketDetailView
      // Ticket อ้างอิง leads from one Ticket straight to another.
      key={id}
      initial={ticket.data}
      readAt={new Date().toISOString()}
      options={options.data}
      assignees={assignees.data}
      companyName={
        session?.companies.find((each) => each.id === session.active_company_id)
          ?.name ?? ""
      }
      canOpenCustomer={can(session, "crm.customer.read")}
      canOpenContract={can(session, "legal.contract.read")}
    />
  );
}
