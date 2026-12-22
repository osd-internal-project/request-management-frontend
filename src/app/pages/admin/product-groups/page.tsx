import { redirect } from "next/navigation";
import { Alert } from "antd";
import { PageHeader } from "@/components/admin/page-header";
import { ProductGroupsAdmin } from "@/components/admin/product-groups-admin";
import { apiGet } from "@/lib/api/core";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";
import type { CrmConfig } from "@/lib/api/types";

const m = messages.customers.admin.productGroups;

/** ตั้งค่า Product Group (admin.crm.manage) — the Lead form's Product Group and Sub Product choices. */
export default async function ProductGroupsAdminPage() {
  const session = await getSession();
  if (!can(session, "admin.crm.manage")) redirect(HOME_PATH);

  const config = await apiGet<CrmConfig>("/admin/crm/config");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={m.title} subtitle={m.subtitle} />
      {/* No form without the real list: an empty editor could be saved over it. */}
      {config.ok ? (
        <ProductGroupsAdmin groups={config.data.leadProductGroups ?? []} />
      ) : (
        <Alert
          type="error"
          showIcon
          title={messages.common.loadError}
          description={config.error.message}
        />
      )}
    </div>
  );
}
