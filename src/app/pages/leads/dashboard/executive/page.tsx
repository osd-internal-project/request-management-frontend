import { redirect } from "next/navigation";
import { Alert } from "antd";
import { OwnerFilter } from "@/components/crm/leads/dashboard/dashboard-filters";
import { DashboardHeader } from "@/components/crm/leads/dashboard/dashboard-header";
import { SalesOverviewView } from "@/components/crm/leads/dashboard/sales-overview-view";
import { getLeadExecutiveDashboard } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

const m = messages.leadDashboards;

/** ภาพรวมงานขายบน Lead สำหรับผู้บริหาร — ฉบับย่อของ Sales Overview. Gate-before-fetch. */
export default async function LeadExecutiveDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ owner?: string }>;
}) {
  const session = await getSession();
  if (!can(session, "crm.salesexecutive.read")) redirect(HOME_PATH);

  const { owner } = await searchParams;
  const result = await getLeadExecutiveDashboard({ owner_id: owner });

  return (
    <div className="flex flex-col gap-4">
      <DashboardHeader
        title={m.executiveTitle}
        subtitle={m.executiveSubtitle}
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
          canOverview={can(session, "crm.salesoverview.read")}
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
