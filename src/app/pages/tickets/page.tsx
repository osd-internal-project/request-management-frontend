import { redirect } from "next/navigation";
import { LoadError } from "@/components/coordination/load-error";
import { TicketListView } from "@/components/coordination/ticket-list";
import {
  readTicketParams,
  ticketQuery,
} from "@/components/coordination/ticket-query";
import { getCoordinationOptions } from "@/lib/api/call-logs";
import { getTicketAssignees, getTickets } from "@/lib/api/tickets";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** Ticket — งานของฉัน ของทีม ที่ฉันเปิด และทั้งหมดที่เห็นได้ (`ticket.read`). */
export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await getSession();
  if (!can(session, "ticket.read")) redirect(HOME_PATH);

  const params = readTicketParams(await searchParams);
  const defaultTab = can(session, "ticket.work")
    ? "mine"
    : can(session, "ticket.create")
      ? "opened"
      : "all";
  const [list, options, assignees] = await Promise.all([
    getTickets(ticketQuery(params, defaultTab)),
    getCoordinationOptions(),
    getTicketAssignees(),
  ]);
  if (!list.ok || !options.ok || !assignees.ok) {
    const failed = [list, options, assignees].find((each) => !each.ok);
    return (
      <LoadError
        title={messages.tickets.loadFailed}
        detail={failed?.ok === false ? failed.error.message : undefined}
      />
    );
  }

  return (
    <TicketListView
      params={params}
      defaultTab={defaultTab}
      list={list.data}
      options={options.data}
      assignees={assignees.data}
      asOf={new Date().toISOString()}
      canCreate={can(session, "ticket.create")}
      canExport={can(session, "coordination.export")}
    />
  );
}
