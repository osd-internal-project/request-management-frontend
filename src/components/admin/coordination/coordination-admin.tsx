"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Button,
  Card,
  ConfigProvider,
  Empty,
  Grid,
  Input,
  Select,
  Table,
  Tag,
} from "antd";
import Text from "antd/es/typography/Text";
import type {
  CoordinationSettings,
  Coverage,
} from "@/lib/api/coordination/types";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import { SettingDialog, type PersonChoice } from "./setting-dialog";
import {
  categoryPath,
  peopleIn,
  rowsOf,
  SETTING_LISTS,
  toAmount,
  type SettingList,
  type SettingRow,
} from "./setting-lists";

const m = messages.coordinationSettings;

const MAX_NAMES = 3;
const shortList = (names: readonly string[]) =>
  names.length > MAX_NAMES
    ? m.andMore(names.slice(0, MAX_NAMES).join(", "), names.length - MAX_NAMES)
    : names.join(", ");

const duration = (hours: number, coverage: Coverage) =>
  `${toAmount(hours, coverage)} ${m.duration[coverage]}`;

interface Column {
  readonly title: string;
  readonly render: (row: SettingRow) => ReactNode;
}

/** What a list shows between its name and its status. */
function columnsOf(
  list: SettingList,
  { options, jobTypes, workTypes, symptoms }: CoordinationSettings,
): Column[] {
  const priorityNames = (ids: readonly string[]) =>
    options.priority
      .filter((each) => ids.includes(each.id))
      .map((each) => each.name);

  switch (list) {
    case "job_types":
      return [
        {
          title: m.columns.requestType,
          render: (row) => row.list === "job" && row.data.requestTypes.join(", "),
        },
        {
          title: m.columns.priority,
          render: (row) =>
            row.list === "job" && priorityNames(row.data.priorityIds).join(", "),
        },
        {
          title: m.columns.time,
          render: (row) =>
            row.list === "job" &&
            (row.data.hours === null ? (
              <Tag color="warning">{m.noTime}</Tag>
            ) : (
              duration(Number(row.data.hours), row.data.coverage)
            )),
        },
      ];
    case "work_types":
      return [
        {
          title: m.columns.category,
          render: (row) =>
            row.list === "work" && categoryPath(row.data.parentId, workTypes),
        },
        {
          title: m.columns.symptoms,
          render: (row) => {
            const count = new Set(
              symptoms
                .filter((each) => each.workTypeIds.includes(row.key))
                .map((each) => each.name),
            ).size;
            return count ? (
              m.items(count)
            ) : (
              <Text type="secondary">{m.noSymptoms}</Text>
            );
          },
        },
      ];
    case "symptoms":
      return [
        {
          title: m.columns.products,
          render: (row) =>
            row.list === "symptom" &&
            shortList(
              workTypes
                .filter((each) => row.data.workTypeIds.includes(each.id))
                .map((each) => each.name),
            ),
        },
        {
          title: m.columns.levels,
          render: (row) =>
            row.list === "symptom" &&
            options.priority.flatMap((priority) =>
              row.data.levels
                .filter((level) => level.priorityId === priority.id)
                .map((level) => (
                  <span key={priority.id} className="block whitespace-nowrap">
                    {priority.name} {duration(level.hours, level.coverage)}
                  </span>
                )),
            ),
        },
      ];
    case "priority":
      return [
        {
          title: m.columns.usedInJobTypes,
          render: (row) =>
            m.items(
              jobTypes.filter((job) => job.priorityIds.includes(row.key)).length,
            ),
        },
      ];
    case "sub_status":
      return [
        {
          title: m.columns.forStatus,
          render: (row) =>
            row.list === "option" &&
            row.data.forStatus &&
            m.statusOf[row.data.forStatus],
        },
      ];
    case "cause":
      return [
        {
          title: m.columns.description,
          render: (row) => row.list === "option" && row.data.description,
        },
      ];
    case "teams":
      return [
        {
          title: m.columns.people,
          render: (row) =>
            row.list === "team" &&
            (row.data.empty ? (
              <Tag color="warning">{m.noMembers}</Tag>
            ) : (
              m.peopleCount(peopleIn(row.data))
            )),
        },
        {
          title: m.columns.extraMembers,
          render: (row) =>
            row.list === "team" &&
            (row.data.extraMembers
              .map((person) => person.displayName)
              .join(", ") || <Text type="secondary">{m.none}</Text>),
        },
      ];
    default:
      return [];
  }
}

function ActiveTag({ active }: { readonly active: boolean }) {
  return (
    <Tag color={active ? "success" : "default"} className="me-0!">
      {active ? m.active : m.inactive}
    </Tag>
  );
}

/**
 * หน้าตั้งค่าการประสานงาน: eleven lists on the left, the open one on the right.
 * Nothing is deleted — a closed value leaves the forms and stays on old Tickets.
 */
export function CoordinationAdmin({
  settings,
  initialList,
  people,
  canOpenOrg,
}: {
  readonly settings: CoordinationSettings;
  readonly initialList: SettingList;
  readonly people: readonly PersonChoice[] | null;
  readonly canOpenOrg: boolean;
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const isPhone = Grid.useBreakpoint().md === false;
  const [list, setList] = useState(initialList);
  const [search, setSearch] = useState("");
  /** `null` = closed. `row: null` = adding. */
  const [dialog, setDialog] = useState<{ row: SettingRow | null } | null>(null);

  const rows = rowsOf(list, settings);
  const wanted = search.trim().toLowerCase();
  const shown = rows.filter((row) => row.name.toLowerCase().includes(wanted));
  const columns = columnsOf(list, settings);
  const hasStatus = list !== "teams";
  const help = m.help[list];
  const emptyText = wanted
    ? m.notFound(search.trim())
    : list === "teams"
      ? m.noTeams
      : m.empty;

  function open(next: SettingList) {
    setList(next);
    setSearch("");
    // Keeps the open list on reload and in a copied link, without a new fetch.
    window.history.replaceState(null, "", `?list=${next}`);
  }

  return (
    // Fingers need 44px; the app's 32px controls are sized for a mouse.
    <ConfigProvider
      theme={isPhone ? { token: { controlHeight: 44 } } : undefined}
    >
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <Card className="hidden! md:block!" styles={{ body: { padding: 8 } }}>
          <nav aria-label={m.listsLabel}>
            {SETTING_LISTS.map((each) => (
              <button
                key={each}
                type="button"
                aria-current={each === list ? "true" : undefined}
                onClick={() => open(each)}
                className={`flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-1 text-left ${
                  each === list
                    ? "bg-[var(--app-primary-soft)] font-medium text-[var(--app-primary)]"
                    : "text-[var(--app-text-secondary)] hover:bg-[var(--app-primary-pale)] hover:text-[var(--app-primary)]"
                }`}
              >
                {m.lists[each]}
                <span className="font-normal text-[var(--app-text-muted)] tabular-nums">
                  {rowsOf(each, settings).length}
                </span>
              </button>
            ))}
          </nav>
        </Card>

        <label className="flex flex-col gap-1 md:hidden">
          {m.pickList}
          <Select<SettingList>
            value={list}
            onChange={open}
            options={SETTING_LISTS.map((each) => ({
              value: each,
              label: m.withCount(m.lists[each], rowsOf(each, settings).length),
            }))}
          />
        </label>

        <Card
          title={m.lists[list]}
          styles={{ header: { paddingInline: 16 }, body: { padding: 0 } }}
          extra={
            list === "teams" ? (
              canOpenOrg && (
                <Link
                  href={ROUTES.adminOrg}
                  className="inline-flex min-h-11 items-center md:min-h-0"
                >
                  {m.openOrg}
                </Link>
              )
            ) : (
              <Button type="primary" onClick={() => setDialog({ row: null })}>
                {m.add}
              </Button>
            )
          }
        >
          <div className="flex flex-col gap-2 px-4 py-3">
            <Input
              className="max-w-80"
              aria-label={m.search}
              placeholder={m.search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {help && <Text type="secondary">{help}</Text>}
          </div>

          <Table<SettingRow>
            className="hidden md:block"
            size="small"
            rowKey="key"
            loading={refreshing}
            dataSource={shown}
            pagination={false}
            locale={{ emptyText }}
            onRow={(row) => ({
              onClick: () => setDialog({ row }),
              className: "cursor-pointer",
            })}
            columns={[
              {
                title: m.columns.name,
                key: "name",
                render: (_, row) => (
                  // A real button, so the row also opens from the keyboard.
                  <button
                    type="button"
                    className={`cursor-pointer text-left font-medium hover:underline ${
                      row.active
                        ? "text-[var(--app-primary)]"
                        : "text-[var(--app-text-muted)]"
                    }`}
                  >
                    {row.name}
                  </button>
                ),
              },
              ...columns.map(({ title, render }) => ({
                title,
                key: title,
                render: (_: unknown, row: SettingRow) => render(row),
              })),
              ...(hasStatus
                ? [
                    {
                      title: m.columns.status,
                      key: "status",
                      width: 90,
                      render: (_: unknown, row: SettingRow) => (
                        <ActiveTag active={row.active} />
                      ),
                    },
                  ]
                : []),
            ]}
          />

          <ul className="m-0 list-none p-0 md:hidden">
            {shown.length === 0 && (
              <li className="py-6">
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={emptyText}
                />
              </li>
            )}
            {shown.map((row) => (
              <li key={row.key} className="border-t border-[var(--app-border-soft)]">
                <button
                  type="button"
                  onClick={() => setDialog({ row })}
                  className="flex min-h-11 w-full cursor-pointer flex-col gap-1 px-4 py-3 text-left"
                >
                  <span className="flex w-full items-start justify-between gap-3">
                    <span className="min-w-0 font-medium break-words">
                      {row.name}
                    </span>
                    {hasStatus && <ActiveTag active={row.active} />}
                  </span>
                  {columns.map(({ title, render }) => (
                    <span
                      key={title}
                      className="text-xs text-[var(--app-text-secondary)]"
                    >
                      {title}: {render(row)}
                    </span>
                  ))}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {dialog && (
        <SettingDialog
          list={list}
          row={dialog.row}
          settings={settings}
          people={people}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            startRefresh(() => router.refresh());
          }}
        />
      )}
    </ConfigProvider>
  );
}
