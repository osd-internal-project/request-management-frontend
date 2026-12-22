"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button, Input, Select } from "antd";
import Text from "antd/es/typography/Text";
import { RefreshCw } from "lucide-react";
import type { LeadDashOwner } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { formatDay } from "./format";
import {
  customRange,
  PERIOD_PRESETS,
  type DateRange,
} from "./reporting-period";

const m = messages.leadDashboards;
const ALL = "__all__";
const DEFAULT = "default";

/** ตัวกรองอยู่ใน URL — ลิงก์ที่ส่งต่อเปิดมุมเดียวกัน และ server เป็นคนดึงข้อมูล. */
function useQueryNavigate() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  return (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const query = next.toString();
    router.push(query ? `${pathname}?${query}` : pathname);
  };
}

export function ownerLabel(owner: { id: string; name: string | null }) {
  return owner.name ?? (owner.id === "unassigned" ? m.unassigned : owner.id);
}

/** พนักงานขาย (แคบลงได้อย่างเดียว) + โหลดใหม่. */
export function OwnerFilter({
  owners,
  ownerId,
}: {
  owners: LeadDashOwner[];
  ownerId: string | null;
}) {
  const navigate = useQueryNavigate();
  const router = useRouter();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        aria-label={m.owner}
        className="min-w-56"
        showSearch
        optionFilterProp="label"
        value={ownerId ?? ALL}
        onChange={(value) => navigate({ owner: value === ALL ? null : value })}
        options={[
          { value: ALL, label: m.allOwners },
          ...owners.map((owner) => ({
            value: owner.id,
            label: ownerLabel(owner),
          })),
        ]}
      />
      <Button icon={<RefreshCw size={14} />} onClick={() => router.refresh()}>
        {m.refresh}
      </Button>
    </div>
  );
}

/**
 * ช่วงรายงาน. `allowDefault` = มีตัวเลือก "60 วันรอบวันนี้" (ไม่ส่งช่วง).
 * กำหนดเอง: ยังไม่กด "ใช้ช่วงนี้" หรือช่วงไม่ครบ/กลับหัว จะไม่เปลี่ยน URL —
 * ผลเดิมอยู่บนจอต่อ.
 */
export function PeriodFilter({
  preset,
  range,
  allowDefault,
}: {
  /** preset ที่ใช้อยู่ — `default` = ไม่มีช่วง. */
  preset: string;
  /** ช่วงที่ API ใช้จริง (null = ไม่มีช่วง). */
  range: DateRange | null;
  allowDefault: boolean;
}) {
  const navigate = useQueryNavigate();
  const [custom, setCustom] = useState(preset === "custom");
  const [from, setFrom] = useState(range?.from ?? "");
  const [to, setTo] = useState(range?.to ?? "");
  const valid = customRange(from, to);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Text type="secondary" className="text-xs">
          {m.period.label}
        </Text>
        <Select
          aria-label={m.period.label}
          className="min-w-44"
          value={custom ? "custom" : preset}
          onChange={(value) => {
            if (value === "custom") {
              setCustom(true);
              return;
            }
            setCustom(false);
            navigate({
              period: value === DEFAULT ? null : value,
              from: null,
              to: null,
            });
          }}
          options={[
            ...(allowDefault
              ? [{ value: DEFAULT, label: m.period.presets.default }]
              : []),
            ...PERIOD_PRESETS.map((id) => ({
              value: id,
              label: m.period.presets[id],
            })),
          ]}
        />
        {custom ? (
          <>
            <Input
              type="date"
              aria-label={m.period.from}
              className="w-40!"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
            <Text type="secondary">{m.period.to}</Text>
            <Input
              type="date"
              aria-label={m.period.to}
              className="w-40!"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
            <Button
              type="primary"
              disabled={!valid}
              onClick={() =>
                valid &&
                navigate({ period: "custom", from: valid.from, to: valid.to })
              }
            >
              {m.period.apply}
            </Button>
          </>
        ) : (
          range && (
            <Text type="secondary" className="text-xs">
              {m.period.range(formatDay(range.from), formatDay(range.to))}
            </Text>
          )
        )}
      </div>
      {custom && !valid && (from || to) && (
        <Text type="warning" className="text-xs">
          {m.period.incomplete}
        </Text>
      )}
    </div>
  );
}
