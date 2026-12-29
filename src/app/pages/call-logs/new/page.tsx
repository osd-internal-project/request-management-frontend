import { redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { CallLogForm } from "@/components/coordination/call-log-form";
import { LoadError } from "@/components/coordination/load-error";
import { getCallLogFormOptions } from "@/lib/api/call-logs";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/** บันทึก Call log (`calllog.manage`). */
export default async function NewCallLogPage() {
  const session = await getSession();
  if (!can(session, "calllog.manage")) redirect(ROUTES.callLogs);

  const options = await getCallLogFormOptions();
  const company = session?.companies.find(
    (each) => each.id === session.active_company_id,
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={messages.callLogs.newTitle}
        subtitle={company && messages.callLogs.inCompany(company.name)}
      />
      {options.ok ? (
        <CallLogForm
          options={options.data}
          canSearchCustomers={can(session, "crm.customer.read")}
        />
      ) : (
        <LoadError
          title={messages.common.loadError}
          detail={options.error.message}
        />
      )}
    </div>
  );
}
