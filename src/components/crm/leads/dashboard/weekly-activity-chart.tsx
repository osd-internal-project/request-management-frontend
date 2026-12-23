"use client";

import { useState } from "react";
import { Button, Empty, Table, Tooltip } from "antd";
import Text from "antd/es/typography/Text";
import type { LeadDashWeek } from "@/lib/api/reports";
import { messages } from "@/lib/messages";
import { count, formatDay } from "./format";

const m = messages.leadDashboards.weekly;

/*
  สี่ชนิดเรียงคงที่ — สีตามชนิด ไม่ตามลำดับขนาด. ชุดสีผ่านการตรวจแยกแยะสำหรับ
  ผู้มองเห็นสีบกพร่องแล้ว; สองสีหลังตัดกับพื้นขาวต่ำกว่า 3:1 จึงมีป้ายยอดรวม
  tooltip และตารางให้อ่านค่าได้โดยไม่พึ่งสี.
*/
const SERIES = [
  { key: "call", label: m.call, color: "#2a78d6" },
  { key: "meeting", label: m.meeting, color: "#eb6834" },
  { key: "email", label: m.email, color: "#1baf7a" },
  { key: "other", label: m.other, color: "#eda100" },
] as const;

const PLOT_HEIGHT = 168;

export function WeeklyActivityChart({ weeks }: { weeks: LeadDashWeek[] }) {
  const [showTable, setShowTable] = useState(false);
  const max = Math.max(...weeks.map((week) => week.total), 0);

  if (max === 0) return <Empty description={m.empty} />;

  // ป้ายตัวเลขเฉพาะสัปดาห์ที่สูงสุดกับสัปดาห์ล่าสุด — ที่เหลืออ่านจาก tooltip
  const peak = weeks.findIndex((week) => week.total === max);
  const last = weeks.length - 1;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
          {SERIES.map((series) => (
            <li key={series.key} className="flex items-center gap-1.5 text-xs">
              <span
                aria-hidden
                className="inline-block size-2.5 rounded-sm"
                style={{ background: series.color }}
              />
              {series.label}
            </li>
          ))}
        </ul>
        <Button
          type="link"
          size="small"
          onClick={() => setShowTable((shown) => !shown)}
        >
          {showTable ? m.hideTable : m.showTable}
        </Button>
      </div>

      <div
        role="img"
        aria-label={m.title}
        className="flex items-end gap-1 border-b border-gray-200"
      >
        {weeks.map((week, index) => (
          <Tooltip
            key={week.week_start}
            title={
              <div className="text-xs">
                <div className="font-semibold">
                  {m.weekOf(formatDay(week.week_start))}
                </div>
                {SERIES.map((series) => (
                  <div key={series.key} className="flex justify-between gap-4">
                    <span>{series.label}</span>
                    <span className="tabular-nums">
                      {count(week[series.key])}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between gap-4 font-semibold">
                  <span>{m.total}</span>
                  <span className="tabular-nums">{count(week.total)}</span>
                </div>
              </div>
            }
          >
            <div
              className="flex min-w-0 flex-1 cursor-default flex-col items-center justify-end hover:bg-gray-50"
              style={{ height: PLOT_HEIGHT + 20 }}
            >
              <span className="h-5 text-xs tabular-nums text-gray-600">
                {index === peak || index === last ? count(week.total) : ""}
              </span>
              <div
                className="flex w-full max-w-7 flex-col-reverse gap-0.5 overflow-hidden rounded-t"
                style={{ height: (week.total / max) * PLOT_HEIGHT }}
              >
                {SERIES.filter((series) => week[series.key] > 0).map(
                  (series) => (
                    <div
                      key={series.key}
                      style={{
                        background: series.color,
                        flexGrow: week[series.key],
                        flexBasis: 0,
                        minHeight: 2,
                      }}
                    />
                  ),
                )}
              </div>
            </div>
          </Tooltip>
        ))}
      </div>
      <div className="flex gap-1">
        {weeks.map((week, index) => (
          <Text
            key={week.week_start}
            type="secondary"
            className="min-w-0 flex-1 text-center text-[10px] whitespace-nowrap"
          >
            {index % 3 === 0 || index === last
              ? formatDay(week.week_start)
              : ""}
          </Text>
        ))}
      </div>

      {showTable && (
        <Table<LeadDashWeek>
          rowKey="week_start"
          size="small"
          pagination={false}
          scroll={{ x: true }}
          dataSource={[...weeks].reverse()}
          columns={[
            {
              title: m.week,
              dataIndex: "week_start",
              render: (day: string) => formatDay(day),
            },
            ...SERIES.map((series) => ({
              title: series.label,
              dataIndex: series.key,
              align: "right" as const,
              render: count,
            })),
            {
              title: m.total,
              dataIndex: "total",
              align: "right",
              render: count,
            },
          ]}
        />
      )}
    </div>
  );
}
