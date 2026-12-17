import { redirect } from "next/navigation";
import { Alert } from "antd";
import { OwnerFilter } from "@/components/crm/leads/dashboard/dashboard-filters";
import { DashboardHeader } from "@/components/crm/leads/dashboard/dashboard-header";
import { SalesOverviewView } from "@/components/crm/leads/dashboard/sales-overview-view";
import { getLeadSalesOverview } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

const m = messages.leadDashboards;

/** Sales Overview — ภาพรวมงานขายบน Lead ฉบับเต็ม. Gate-before-fetch. */
export default async function LeadSalesOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  const session = await getSession();
  if (!can(session, "crm.salesoverview.read")) redirect(HOME_PATH);

  const { owner } = await searchParams;
  const result = await getLeadSalesOverview({ owner_id: owner });

  return (
    <div className="flex flex-col gap-4">
      <DashboardHeader
        title={m.overviewTitle}
        subtitle={m.overviewSubtitle}
        asOf={result.ok ? result.data.as_of : undefined}
        filters={
          result.ok && (
            <OwnerFilter
              owners={result.data.owners}
              ownerId={result.data.owner_id}
            />
          )
        }
      />
      {result.ok ? (
        <SalesOverviewView
          data={result.data}
          canFollowUp={can(session, "crm.followup.read")}
        />
      ) : (
        <Alert
          type="error"
          showIcon
          title={messages.common.loadError}
          description={result.error.message}
        />
      )}
    </div>
  );
}
