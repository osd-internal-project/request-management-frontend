import { redirect } from "next/navigation";
import { Card } from "antd";
import Title from "antd/es/typography/Title";
import { messages } from "@/lib/messages";
import { can, canAny, getSession } from "@/lib/session";
import { KbGaps } from "@/components/kb/kb-gaps";
import { HOME_PATH } from "@/lib/routes";
import { MENU_GATES } from "@/app/configs/menu";

/** CD-266 — what the knowledge base can't answer yet, and who is filling it. */
export default async function KbGapsPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  const session = await getSession();
  if (!canAny(session, MENU_GATES.kb)) redirect(HOME_PATH);
  const { id } = await searchParams;
  return (
    <div className="space-y-3">
      <Title level={3} className="!mb-1">
        {messages.kb.gaps.title}
      </Title>
      <Card>
        <KbGaps canManage={can(session, "kb.article.manage")} focusId={id} />
      </Card>
    </div>
  );
}
