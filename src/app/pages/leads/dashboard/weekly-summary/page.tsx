import { redirect } from "next/navigation";
import { Alert } from "antd";
import {
  OwnerFilter,
  PeriodFilter,
} from "@/components/crm/leads/dashboard/dashboard-filters";
import { DashboardHeader } from "@/components/crm/leads/dashboard/dashboard-header";
import {
  customRange,
  parsePreset,
  presetRange,
} from "@/components/crm/leads/dashboard/reporting-period";
import { WeeklySummaryView } from "@/components/crm/leads/dashboard/weekly-summary-view";
import { getLeadWeeklySummary } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

const m = messages.leadDashboards;

/**
 * Weekly Summary — นัดเข้าพบลูกค้าในช่วงที่เลือก ตั้งต้นที่สัปดาห์หน้า เพื่อใช้
 * วางแผนล่วงหน้า. Gate-before-fetch.
 */
export default async function LeadWeeklySummaryPage({
  searchParams,
}: {
  searchParams: Promise<{
    owner?: string;
    period?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const session = await getSession();
  if (!can(session, "crm.weeklysummary.read")) redirect(HOME_PATH);

  const query = await searchParams;
  const asked = parsePreset(query.period);
  const custom = asked === "custom" ? customRange(query.from, query.to) : null;
  // หน้านี้มีช่วงเสมอ — ช่วงกำหนดเองที่ใช้ไม่ได้ตกกลับเป็นสัปดาห์หน้า
  const preset = custom
    ? "custom"
    : asked && asked !== "custom"
      ? asked
      : "next_week";
  const range = custom ?? presetRange(preset)!;
  const result = await getLeadWeeklySummary({
    owner_id: query.owner,
    ...range,
  });

  return (
    <div className="flex flex-col gap-4">
      <DashboardHeader
        title={m.weeklyTitle}
        subtitle={m.weeklySubtitle}
        asOf={result.ok ? result.data.as_of : undefined}
        filters={
          <>
            {result.ok && (
              <OwnerFilter
                owners={result.data.owners}
                ownerId={result.data.owner_id}
              />
            )}
            <PeriodFilter
              key={`${preset}-${range.from}-${range.to}`}
              preset={preset}
              range={range}
              allowDefault={false}
            />
          </>
        }
      />
      {result.ok ? (
        <WeeklySummaryView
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
