"use client";

import Link from "next/link";
import Text from "antd/es/typography/Text";
import type { CustomerContext } from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { when } from "./format";

const m = messages.callLogs;

/** What has already happened with this customer, before the same thing is recorded twice. */
export function CustomerPanel({
  customer,
}: {
  readonly customer: CustomerContext;
}) {
  return (
    <div className="flex flex-col gap-4">
      <section>
        <h3 className="mt-0 mb-2 text-sm font-semibold">
          {m.customerPanel.recent}
        </h3>
        {customer.recentCallLogs.length ? (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {customer.recentCallLogs.map((log) => (
              <li key={log.id}>
                {/* A new tab: the form behind it is half filled in. */}
                <Link href={ROUTES.callLogDetail(log.id)} target="_blank">
                  {log.subject}
                </Link>
                <Text type="secondary" className="block text-xs">
                  {when(log.contactedAt)} · {log.typeName}
                </Text>
              </li>
            ))}
          </ul>
        ) : (
          <Text type="secondary">{m.customerPanel.neverContacted}</Text>
        )}
      </section>
      <section>
        <h3 className="mt-0 mb-1 text-sm font-semibold">{m.fields.sale}</h3>
        {customer.saleName ?? <Text type="secondary">{m.none}</Text>}
      </section>
    </div>
  );
}
