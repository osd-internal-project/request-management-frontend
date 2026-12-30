import { redirect } from "next/navigation";
import { CoordinationAdmin } from "@/components/admin/coordination/coordination-admin";
import { toSettingList } from "@/components/admin/coordination/setting-lists";
import { PageHeader } from "@/components/admin/page-header";
import { LoadError } from "@/components/coordination/load-error";
import { getCoordinationSettings } from "@/lib/api/coordination";
import { getAllDirectoryUsers } from "@/lib/api/users";
import { messages } from "@/lib/messages";
import { HOME_PATH } from "@/lib/routes";
import { can, canAny, getSession } from "@/lib/session";

/** ตั้งค่าการประสานงาน — ตัวเลือก เวลา และสมาชิกเพิ่มของทีม สำหรับ Call log และ Ticket. */
export default async function CoordinationSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string }>;
}) {
  const session = await getSession();
  if (!can(session, "admin.coordination.manage")) redirect(HOME_PATH);

  const [{ list }, settings, people] = await Promise.all([
    searchParams,
    getCoordinationSettings(),
    // `GET /users` opens to either of these; without one the picker says so.
    canAny(session, ["user.read", "request.create"])
      ? getAllDirectoryUsers()
      : null,
  ]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={messages.coordinationSettings.title} />
      {settings.ok ? (
        <CoordinationAdmin
          settings={settings.data}
          initialList={toSettingList(list)}
          people={
            people?.ok
              ? people.data.map(({ id, displayName, orgUnitName }) => ({
                  id,
                  name: displayName,
                  unit: orgUnitName,
                }))
              : null
          }
          canOpenOrg={can(session, "admin.org.manage")}
        />
      ) : (
        <LoadError
          title={messages.coordinationSettings.loadFailed}
          detail={settings.error.message}
        />
      )}
    </div>
  );
}
