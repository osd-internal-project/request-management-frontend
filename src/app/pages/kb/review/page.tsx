import { redirect } from "next/navigation";
import { Card } from "antd";
import Title from "antd/es/typography/Title";
import Text from "antd/es/typography/Text";
import { messages } from "@/lib/messages";
import { KbReviewQueue } from "@/components/kb/kb-review-queue";
import { canAny, getSession } from "@/lib/session";
import { HOME_PATH } from "@/lib/routes";
import { MENU_GATES } from "@/app/configs/menu";

const r = messages.kb.review;

/** CD-260 — what waits for review, and what is due for review. */
export default async function KbReviewPage() {
  if (!canAny(await getSession(), MENU_GATES.kb)) redirect(HOME_PATH);
  return (
    <div className="space-y-3">
      <div>
        <Title level={3} className="!mb-1">
          {r.queueTitle}
        </Title>
        <Text type="secondary">{r.queueHint}</Text>
      </div>
      <Card>
        <KbReviewQueue />
      </Card>
    </div>
  );
}
