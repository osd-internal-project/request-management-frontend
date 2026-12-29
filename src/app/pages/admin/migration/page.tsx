import { redirect } from "next/navigation";
import { DataMigration } from "@/components/admin/data-migration";
import { PageHeader } from "@/components/admin/page-header";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";

/**
 * นำเข้าข้อมูลเดิม (`admin.migration.manage`) — ทางเดียวของการย้ายข้อมูลจากระบบเดิม.
 * เบราว์เซอร์อ่าน .xlsx แล้วส่งแถวเป็นชุด; backend ตรวจและเขียนเบื้องหลัง หน้านี้ถามความคืบหน้า.
 */
export default async function AdminMigrationPage() {
  const session = await getSession();
  if (!can(session, "admin.migration.manage")) redirect(HOME_PATH);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={messages.migration.title}
        subtitle={messages.migration.subtitle}
      />
      <DataMigration />
    </div>
  );
}
