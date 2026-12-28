import { redirect } from "next/navigation";
import { Alert } from "antd";
import { PageHeader } from "@/components/admin/page-header";
import { OpportunityStagesAdmin } from "@/components/admin/opportunity-stages-admin";
import { apiGet } from "@/lib/api/core";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";
import type { CrmConfig } from "@/lib/api/types";

const m = messages.customers.admin.opportunityStages;

/** ตั้งค่าสถานะโอกาสการขาย (admin.crm.manage) — the pipeline's stages, their names, colours and order. */
export default async function OpportunityStatusesAdminPage() {
  const session = await getSession();
  if (!can(session, "admin.crm.manage")) redirect(HOME_PATH);

  const config = await apiGet<CrmConfig>("/admin/crm/config");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={m.title} subtitle={m.subtitle} />
      {/* No form without the real list: an empty editor could be saved over it. */}
      {config.ok && config.data.opportunityStages ? (
        <OpportunityStagesAdmin stages={config.data.opportunityStages} />
      ) : (
        <Alert
          type="error"
          showIcon
          title={messages.common.loadError}
          description={config.ok ? undefined : config.error.message}
        />
      )}
    </div>
  );
}
