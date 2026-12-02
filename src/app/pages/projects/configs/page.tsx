import { redirect } from "next/navigation";
import { ConfigSearch } from "@/components/pm/config-search";
import { canAny, getSession } from "@/lib/session";
import { HOME_PATH } from "@/lib/routes";
import { MENU_GATES } from "@/app/configs/menu";

/** CD-217 — configuration values across every project one may see. */
export default async function ProjectConfigsPage() {
  if (!canAny(await getSession(), MENU_GATES.projects)) redirect(HOME_PATH);
  return <ConfigSearch />;
}
