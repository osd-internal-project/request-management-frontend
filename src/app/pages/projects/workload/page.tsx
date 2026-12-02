import { redirect } from "next/navigation";
import { TeamWorkload } from "@/components/pm/team-workload";
import { canAny, getSession } from "@/lib/session";
import { HOME_PATH } from "@/lib/routes";
import { MENU_GATES } from "@/app/configs/menu";

/** CD-180 — the team's load week by week across projects. */
export default async function ProjectWorkloadPage() {
  if (!canAny(await getSession(), MENU_GATES.projects)) redirect(HOME_PATH);
  return <TeamWorkload />;
}
