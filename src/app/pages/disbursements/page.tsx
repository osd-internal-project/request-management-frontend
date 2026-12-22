import { redirect } from "next/navigation";
import { DisbursementList } from "@/components/disbursement/disbursement-list";
import { HOME_PATH } from "@/lib/routes";
import { canAny, getSession } from "@/lib/session";
import { MENU_GATES } from "@/app/configs/menu";

/** การเบิก — one list (`disbursement.list.read` or accounting's rights); the queues are filters kept in the URL. */
export default async function DisbursementsPage() {
  const session = await getSession();
  if (!canAny(session, MENU_GATES.disbursement)) redirect(HOME_PATH);
  return (
    <DisbursementList
      canSeeAll={canAny(session, ["disbursement.read.any", "disbursement.pay"])}
    />
  );
}
