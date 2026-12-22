import { redirect } from "next/navigation";
import { Alert } from "antd";
import {
  OwnerFilter,
  PeriodFilter,
} from "@/components/crm/leads/dashboard/dashboard-filters";
import { DashboardHeader } from "@/components/crm/leads/dashboard/dashboard-header";
import { FollowUpView } from "@/components/crm/leads/dashboard/follow-up-view";
import {
  customRange,
  parsePreset,
  presetRange,
} from "@/components/crm/leads/dashboard/reporting-period";
import { getLeadFollowUpCenter } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

const m = messages.leadDashboards;

/**
 * Follow-up & Action Center — รายการทำงานบน Lead. ไม่เลือกช่วง = 60 วันรอบวันนี้
 * (ค่าตั้งต้นของ API). Gate-before-fetch.
 */
export default async function LeadFollowUpPage({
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
  if (!can(session, "crm.followup.read")) redirect(HOME_PATH);

  const query = await searchParams;
  const preset = parsePreset(query.period);
  // ช่วงกำหนดเองที่ไม่ครบหรือกลับหัวถูกเมิน — หน้าเปิดด้วยค่าตั้งต้นแทน 400
  const range =
    preset === "custom"
      ? customRange(query.from, query.to)
      : preset
        ? presetRange(preset)
        : null;
  const result = await getLeadFollowUpCenter({
    owner_id: query.owner,
    ...range,
  });

  return (
    <div className="flex flex-col gap-4">
      <DashboardHeader
        title={m.followUpTitle}
        subtitle={m.followUpSubtitle}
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
              key={`${preset}-${range?.from}-${range?.to}`}
              preset={range && preset ? preset : "default"}
              range={range}
              allowDefault
            />
          </>
        }
      />
      {result.ok ? (
        <FollowUpView data={result.data} />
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
