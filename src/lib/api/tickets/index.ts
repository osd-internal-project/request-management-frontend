import { apiGet } from "../core";
import type { TicketAssignees, TicketDetail, TicketList } from "./types";

export const getTickets = (query: URLSearchParams) =>
  apiGet<TicketList>(`/tickets?${query}`);

export const getTicket = (id: string) =>
  apiGet<TicketDetail>(`/tickets/${encodeURIComponent(id)}`);

export const getTicketAssignees = () =>
  apiGet<TicketAssignees>("/coordination/assignees");
