import type { ReactNode } from "react";
import Title from "antd/es/typography/Title";
import Text from "antd/es/typography/Text";
import { messages } from "@/lib/messages";
import { formatDateTime } from "./format";

const m = messages.leadDashboards;

/** หัวหน้าของแดชบอร์ดงานขายบน Lead ทั้งสี่ — ชื่อ คำอธิบาย ขอบเขต และตัวกรอง. */
export function DashboardHeader({
  title,
  subtitle,
  asOf,
  filters,
}: {
  title: string;
  subtitle: string;
  asOf?: string;
  filters?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Title level={4} className="mb-0!">
          {title}
        </Title>
        <Text type="secondary">{subtitle}</Text>
        <div>
          <Text type="secondary" className="text-xs">
            {m.scopeNote}
            {asOf ? ` · ${m.asOf(formatDateTime(asOf))}` : ""}
          </Text>
        </div>
      </div>
      {filters && (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
          {filters}
        </div>
      )}
    </div>
  );
}
