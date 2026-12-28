"use client";

import { useMemo, useState } from "react";
import { Alert, App, Button, Drawer, Input, Select, Table, Tag } from "antd";
import Text from "antd/es/typography/Text";
import type { DirectoryUser, OrgUnitNode, RoleRow } from "@/lib/api/types";
import { adminApi } from "@/lib/api/client";
import { grantRole, revokeRole } from "@/lib/api/client-roles";
import { messages } from "@/lib/messages";
import { subtreeIds } from "@/lib/org/org-tree";
import { permissionsOfRoles } from "@/lib/org/role-preview";
import { PermissionOverridesSection } from "./permission-overrides-section";
import { RolePreviewPanel, WhyNotSeen } from "./role-preview-panel";

const m = messages.org.people;
const NO_UNIT = "__none__";

type Action = "grant" | "revoke" | "move";

interface Outcome {
  readonly ok: number;
  readonly total: number;
  readonly failures: readonly string[];
}

/**
 * แท็บ "คน" — everyone in the company with their roles; tick several to grant,
 * revoke or move in one go. Each person is its own call, so one refusal (§5.4,
 * a deactivated role) never hides the others: the outcome names every failure.
 */
export function PeopleAdmin({
  people,
  units,
  roles,
  initialHolders,
  companyId,
  canManageRoles,
}: {
  readonly people: DirectoryUser[];
  readonly units: OrgUnitNode[];
  readonly roles: RoleRow[];
  /** roleId → userIds holding it in this company, read on the server. */
  readonly initialHolders: Readonly<Record<string, readonly string[]>>;
  readonly companyId: string;
  readonly canManageRoles: boolean;
}) {
  const { message } = App.useApp();
  const [holders, setHolders] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      Object.entries(initialHolders).map(([roleId, ids]) => [roleId, [...ids]]),
    ),
  );
  const [unitOf, setUnitOf] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(people.map((person) => [person.id, person.orgUnitId])),
  );
  const [search, setSearch] = useState("");
  const [unitFilter, setUnitFilter] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [action, setAction] = useState<Action>("grant");
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);

  const unitName = useMemo(
    () => new Map(units.map((unit) => [unit.id, unit.name])),
    [units],
  );
  // Picking a unit means everyone under it, as the chart's branch totals count.
  const unitsInFilter = useMemo(
    () =>
      unitFilter && unitFilter !== NO_UNIT
        ? subtreeIds(units, unitFilter)
        : null,
    [units, unitFilter],
  );
  const rolesOf = (userId: string) =>
    roles.filter((role) => holders[role.id]?.includes(userId));

  const rows = people.filter((person) => {
    const term = search.trim().toLowerCase();
    if (
      term &&
      ![person.displayName, person.username, person.email ?? ""].some((value) =>
        value.toLowerCase().includes(term),
      )
    )
      return false;
    if (unitFilter === NO_UNIT && unitOf[person.id]) return false;
    if (unitsInFilter && !unitsInFilter.has(unitOf[person.id] ?? ""))
      return false;
    if (roleFilter && !holders[roleFilter]?.includes(person.id)) return false;
    return true;
  });

  const already =
    action === "grant" && target
      ? picked.filter((id) => holders[target]?.includes(id)).length
      : 0;

  async function apply() {
    if (!target) return;
    setBusy(true);
    const failures: string[] = [];
    let ok = 0;
    const nameOf = (id: string) =>
      people.find((person) => person.id === id)?.displayName ?? id;
    const unit = units.find((each) => each.id === target);

    for (const userId of picked) {
      const result =
        action === "grant"
          ? holders[target]?.includes(userId)
            ? { ok: true as const }
            : await grantRole(userId, {
                role_id: target,
                company_id: companyId,
              })
          : action === "revoke"
            ? holders[target]?.includes(userId)
              ? await revokeRole(userId, target)
              : { ok: true as const }
            : await adminApi(`users/${userId}/org`, {
                method: "PATCH",
                // the unit's head becomes the supervisor, as the move dialog does
                body: JSON.stringify({
                  org_unit_id: target,
                  supervisor_user_id: unit?.managerUserId ?? null,
                }),
              });
      if (result.ok) {
        ok += 1;
        if (action === "grant")
          setHolders((current) => ({
            ...current,
            [target]: [...new Set([...(current[target] ?? []), userId])],
          }));
        if (action === "revoke")
          setHolders((current) => ({
            ...current,
            [target]: (current[target] ?? []).filter((id) => id !== userId),
          }));
        if (action === "move")
          setUnitOf((current) => ({ ...current, [userId]: target }));
      } else {
        failures.push(m.failedFor(nameOf(userId), result.message));
      }
    }

    setBusy(false);
    setOutcome({ ok, total: picked.length, failures });
    if (!failures.length) {
      void message.success(m.done(ok, picked.length));
      setPicked([]);
    }
  }

  const profile = people.find((person) => person.id === profileId) ?? null;
  const profileRoles = profile ? rolesOf(profile.id) : [];

  async function toggleRole(userId: string, roleId: string, on: boolean) {
    const result = on
      ? await grantRole(userId, { role_id: roleId, company_id: companyId })
      : await revokeRole(userId, roleId);
    if (!result.ok) {
      void message.error(result.message);
      return;
    }
    setHolders((current) => ({
      ...current,
      [roleId]: on
        ? [...new Set([...(current[roleId] ?? []), userId])]
        : (current[roleId] ?? []).filter((id) => id !== userId),
    }));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Input.Search
          allowClear
          className="max-w-xs"
          placeholder={m.search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          allowClear
          showSearch
          className="min-w-56"
          placeholder={m.unitFilter}
          optionFilterProp="label"
          value={unitFilter ?? undefined}
          onChange={(value: string | undefined) => setUnitFilter(value ?? null)}
          options={[
            { value: NO_UNIT, label: m.noUnit },
            ...units.map((unit) => ({ value: unit.id, label: unit.name })),
          ]}
        />
        <Select
          allowClear
          showSearch
          className="min-w-48"
          placeholder={m.roleFilter}
          optionFilterProp="label"
          value={roleFilter ?? undefined}
          onChange={(value: string | undefined) => setRoleFilter(value ?? null)}
          options={roles.map((role) => ({ value: role.id, label: role.name }))}
        />
      </div>

      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md bg-[var(--app-primary-soft)] px-3 py-2">
          <Text strong>{m.selected(picked.length)}</Text>
          <Select
            size="small"
            value={action}
            onChange={(value: Action) => {
              setAction(value);
              setTarget(null);
              setOutcome(null);
            }}
            options={[
              ...(canManageRoles
                ? [
                    { value: "grant", label: m.grant },
                    { value: "revoke", label: m.revoke },
                  ]
                : []),
              { value: "move", label: m.move },
            ]}
          />
          <Select
            size="small"
            showSearch
            className="min-w-56"
            optionFilterProp="label"
            placeholder={action === "move" ? m.pickUnit : m.pickRole}
            value={target ?? undefined}
            onChange={(value: string) => {
              setTarget(value);
              setOutcome(null);
            }}
            options={
              action === "move"
                ? units.map((unit) => ({ value: unit.id, label: unit.name }))
                : roles
                    .filter((role) => role.active)
                    .map((role) => ({ value: role.id, label: role.name }))
            }
          />
          {action === "grant" && target && (
            <Text type="secondary" className="text-xs">
              {m.plan(picked.length - already, already)}
            </Text>
          )}
          <Button
            size="small"
            type="primary"
            disabled={!target}
            loading={busy}
            onClick={() => void apply()}
          >
            {action === "grant"
              ? m.grant
              : action === "revoke"
                ? m.revoke
                : m.move}
          </Button>
          <Button size="small" type="text" onClick={() => setPicked([])}>
            {m.clear}
          </Button>
        </div>
      )}

      {outcome && outcome.failures.length > 0 && (
        <Alert
          type="warning"
          showIcon
          closable
          onClose={() => setOutcome(null)}
          title={m.done(outcome.ok, outcome.total)}
          description={
            <ul className="m-0 list-disc pl-4">
              {outcome.failures.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          }
        />
      )}

      <Table
        size="small"
        rowKey="id"
        dataSource={rows}
        pagination={{ pageSize: 50, hideOnSinglePage: true }}
        locale={{ emptyText: m.empty }}
        rowSelection={{
          selectedRowKeys: picked,
          onChange: (keys) => setPicked(keys.map(String)),
        }}
        onRow={(person) => ({
          onClick: () => setProfileId(person.id),
          className: "cursor-pointer",
        })}
        columns={[
          {
            title: m.columns.name,
            key: "name",
            render: (_: unknown, person: DirectoryUser) => (
              <div className="flex flex-col">
                <Text>{person.displayName}</Text>
                <Text type="secondary" className="text-xs">
                  {person.position ?? person.username}
                </Text>
              </div>
            ),
          },
          {
            title: m.columns.unit,
            key: "unit",
            render: (_: unknown, person: DirectoryUser) => {
              const unitId = unitOf[person.id];
              return unitId ? (
                (unitName.get(unitId) ?? person.orgUnitName)
              ) : (
                <Tag color="warning">{m.noUnit}</Tag>
              );
            },
          },
          {
            title: m.columns.roles,
            key: "roles",
            render: (_: unknown, person: DirectoryUser) => (
              <div className="flex flex-wrap gap-1">
                {rolesOf(person.id).map((role) => (
                  <Tag key={role.id} className="m-0!">
                    {role.name}
                  </Tag>
                ))}
              </div>
            ),
          },
        ]}
      />

      <Drawer
        open={Boolean(profile)}
        onClose={() => setProfileId(null)}
        title={profile?.displayName}
        size="large"
      >
        {profile && (
          <div className="flex flex-col gap-4">
            <Text type="secondary">
              {[
                profile.position,
                unitOf[profile.id]
                  ? unitName.get(unitOf[profile.id] ?? "")
                  : m.noUnit,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
            <div className="flex flex-col gap-2">
              <Text strong>{m.profile}</Text>
              <div className="flex flex-wrap gap-1">
                {profileRoles.length === 0 && (
                  <Text type="secondary">{m.noRoles}</Text>
                )}
                {profileRoles.map((role) => (
                  <Tag
                    key={role.id}
                    closable={canManageRoles}
                    onClose={(event) => {
                      event.preventDefault();
                      void toggleRole(profile.id, role.id, false);
                    }}
                  >
                    {role.name}
                  </Tag>
                ))}
              </div>
              {canManageRoles ? (
                <Select
                  size="small"
                  showSearch
                  className="max-w-xs"
                  placeholder={m.addRole}
                  optionFilterProp="label"
                  value={null}
                  onChange={(roleId: string) =>
                    void toggleRole(profile.id, roleId, true)
                  }
                  options={roles
                    .filter(
                      (role) =>
                        role.active &&
                        !profileRoles.some((held) => held.id === role.id),
                    )
                    .map((role) => ({ value: role.id, label: role.name }))}
                />
              ) : (
                <Text type="secondary" className="text-xs">
                  {m.readOnly}
                </Text>
              )}
            </div>
            <RolePreviewPanel
              title={messages.roleAdmin.preview.personTitle}
              permissions={permissionsOfRoles(
                profileRoles.map((role) => role.id),
                roles,
              )}
            />
            <WhyNotSeen
              permissions={permissionsOfRoles(
                profileRoles.map((role) => role.id),
                roles,
              )}
              roles={roles}
            />
            {canManageRoles && (
              <PermissionOverridesSection
                key={profile.id}
                userId={profile.id}
              />
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
