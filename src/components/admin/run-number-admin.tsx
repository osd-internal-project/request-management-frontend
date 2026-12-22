"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, App, Button, Card, Popconfirm, Table, Tabs } from "antd";
import Text from "antd/es/typography/Text";
import { EditOutlined } from "@ant-design/icons";
import {
  RunNumberForm,
  type RunNumberTarget,
} from "@/components/admin/run-number-form";
import {
  deleteRunNumber,
  type RunNumberCatalog,
  type RunNumberCatalogGroup,
  type RunNumberCatalogRow,
} from "@/lib/api/run-numbers";
import { messages } from "@/lib/messages";

const m = messages.runNumbers;

interface Line {
  readonly key: string;
  readonly group: string;
  /** ชื่อกลุ่มคลุมกี่แถว — 0 คือแถวถัดมาของกลุ่มเดิม. */
  readonly groupSpan: number;
  readonly name: string;
  readonly row: RunNumberCatalogRow;
  /** รูปแบบเฉพาะประเภทที่เคยตั้งไว้ ลบแล้วกลับไปใช้ของทุกประเภท. */
  readonly revertable?: boolean;
}

/** กลุ่ม (main) อยู่คอลัมน์ซ้าย คลุมเลขเอกสารและไฟล์ (sub) ของตัวเอง. */
function linesOf(groups: readonly RunNumberCatalogGroup[]): Line[] {
  return groups.flatMap((group) => {
    const rows = group.entries.flatMap((entry) => [
      { name: entry.label, row: entry as RunNumberCatalogRow },
      ...entry.overrides.map((row) => ({
        name: row.scopeKey,
        row,
        revertable: true,
      })),
    ]);

    return rows.map((line, index) => ({
      ...line,
      key: `${line.row.docType}/${line.row.scopeKey}`,
      group: group.label,
      groupSpan: index === 0 ? rows.length : 0,
    }));
  });
}

/**
 * แท็บ → กลุ่ม (main) → เลขเอกสารและไฟล์ของกลุ่ม (sub).
 * ตั้งเฉพาะประเภทคำขอเพิ่มไม่ได้แล้ว แต่ที่เคยตั้งไว้ยังมีผล จึงต้องแสดงให้ลบได้.
 * รายการทั้งหมดมาจาก backend (`RUN_NUMBER_GROUPS`) จึงไม่มีช่องให้พิมพ์ชนิดหรือรหัส.
 */
export function RunNumberAdmin({
  catalog,
}: {
  readonly catalog: RunNumberCatalog;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [target, setTarget] = useState<RunNumberTarget | null>(null);

  function saved(text: string) {
    setTarget(null);
    message.success(text);
    router.refresh();
  }

  async function remove(id: string) {
    const result = await deleteRunNumber(id);
    if (result.ok) saved(m.removed);
    else message.error(result.message);
  }

  return (
    <div className="flex flex-col gap-4">
      {catalog.outage.count > 0 && (
        <Alert
          type="error"
          showIcon
          title={m.outage(catalog.outage.count)}
          description={
            <details>
              <summary className="cursor-pointer">
                {m.outageMore}
              </summary>
              <ul className="mb-0 mt-1 ps-5">
                {catalog.outage.latest.map((row) => (
                  <li key={row.number} className="wrap-anywhere">
                    {row.number}
                  </li>
                ))}
              </ul>
            </details>
          }
        />
      )}

      <Tabs
        items={catalog.areas.map((area) => {
          const lines = linesOf(area.groups);

          return {
            key: area.code,
            label: area.label,
            children: (
              <Table<Line>
                rowKey="key"
                size="small"
                bordered
                dataSource={lines}
                pagination={false}
                scroll={{ x: 640 }}
                rowHoverable={false}
                columns={[
                  {
                    title: m.columnGroup,
                    dataIndex: "group",
                    width: "20%",
                    onCell: (line) => ({
                      rowSpan: line.groupSpan,
                      className: "align-top",
                    }),
                    render: (group: string) => <Text strong>{group}</Text>,
                  },
                  {
                    title: m.columnItem,
                    dataIndex: "name",
                    width: "30%",
                    render: (name: string, line) => (
                      <span className={line.revertable ? "ps-5" : undefined}>
                        {name}
                      </span>
                    ),
                  },
                  {
                    title: m.columnPattern,
                    key: "pattern",
                    onCell: () => ({ className: "p-0!" }),
                    render: (_, { row, name, revertable }) => (
                      <PatternCell
                        label={name}
                        row={row}
                        onEdit={() =>
                          setTarget({ title: name, row, revertable })
                        }
                      />
                    ),
                  },
                ]}
              />
            ),
          };
        })}
      />

      {catalog.unused.length > 0 && (
        <Card size="small" title={m.unusedTitle}>
          <ul className="m-0 list-none p-0">
            {catalog.unused.map((row) => (
              <li key={row.id} className="flex items-center gap-3 py-1">
                <Text className="min-w-0 flex-1 wrap-anywhere">
                  {row.docType} {row.scopeKey}: {row.pattern}
                </Text>
                <Popconfirm
                  title={m.confirmRemove}
                  okText={m.remove}
                  cancelText={m.cancel}
                  onConfirm={() => remove(row.id)}
                >
                  <Button size="small">{m.remove}</Button>
                </Popconfirm>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {target && (
        <RunNumberForm
          key={`${target.row.docType}/${target.row.scopeKey}`}
          target={target}
          onClose={() => setTarget(null)}
          onDone={saved}
        />
      )}
    </div>
  );
}

/** ทั้งช่องกดได้ — ไม่ต้องมีปุ่มแก้ไขทุกแถว. */
function PatternCell({
  label,
  row,
  onEdit,
}: {
  readonly label: string;
  readonly row: RunNumberCatalogRow;
  readonly onEdit: () => void;
}) {
  const { format } = row;

  return (
    <button
      type="button"
      aria-label={
        format ? `${m.editLabel(label)} ${format.pattern}` : m.setUpLabel(label)
      }
      onClick={onEdit}
      className="group flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-2.5 py-2 text-start text-inherit hover:bg-(--app-primary-pale) focus-visible:bg-(--app-primary-pale)"
    >
      {format ? (
        <span className="wrap-anywhere">{format.pattern}</span>
      ) : (
        <span className="text-(--app-primary)">{m.setUp}</span>
      )}
      {format && (
        <EditOutlined
          aria-hidden
          className="text-gray-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100"
        />
      )}
    </button>
  );
}
