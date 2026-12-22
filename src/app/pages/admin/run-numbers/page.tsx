import { redirect } from "next/navigation";
import { Alert } from "antd";
import { RunNumberAdmin } from "@/components/admin/run-number-admin";
import { apiGet } from "@/lib/api/core";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";
import type { RunNumberCatalog } from "@/lib/api/run-numbers";
import { PageHeader } from "@/components/admin/page-header";

/**
 * เลขรันเอกสาร (admin.run-number.manage) — REQ-02.
 * ทุกกลุ่มที่ใช้เลขรัน แก้ได้โดยไม่ต้อง deploy — docs/architecture/run-number.md.
 */
export default async function RunNumbersAdminPage() {
  const session = await getSession();
  if (!can(session, "admin.run-number.manage")) redirect(HOME_PATH);

  const catalog = await apiGet<RunNumberCatalog>("/admin/run-numbers/catalog");
  const m = messages.runNumbers;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={m.title} subtitle={m.subtitle} />

      {catalog.ok ? (
        <RunNumberAdmin catalog={catalog.data} />
      ) : (
        <Alert
          type="error"
          showIcon
          title={messages.common.loadError}
          description={catalog.error.message}
        />
      )}
    </div>
  );
}
