"use client";

import { useState } from "react";
import {
  App,
  Avatar,
  Button,
  Card,
  Checkbox,
  Dropdown,
  Select,
  Tag,
} from "antd";
import { CloseOutlined, MoreOutlined } from "@ant-design/icons";
import Text from "antd/es/typography/Text";
import { crmMenuEntries } from "@/app/configs/menu";
import type {
  OrgMember,
  OrgUnitNode,
  OrgUnitScopeRow,
  RoleRow,
} from "@/lib/api/types";
import { grantRole, revokeRole } from "@/lib/api/client-roles";
import { replaceScopes } from "@/lib/api/client-org-scopes";
import { messages } from "@/lib/messages";
import { permissionsOfRoles } from "@/lib/org/role-preview";
import { SCOPE_PERMISSIONS } from "./group-scope-admin";
import { PermissionOverridesSection } from "./permission-overrides-section";
import { WhyNotSeen } from "./role-preview-panel";

const mc = messages.org.chart;
const LEAD_CODES = [
  "team_lead",
  "department_manager",
  "ceo",
  "cfo",
  "executive",
];

type RoleGroup = keyof typeof mc.person.groups;

/** งาน / หัวหน้า / ผู้ดูแล / ทุกคน — derived from the role, nothing stores it. */
function groupOf(role: RoleRow): RoleGroup {
  if (role.code === "employee") return "base";
  if (role.permissions.some((row) => row.permissionCode.startsWith("admin.")))
    return "admin";
  if (LEAD_CODES.includes(role.code)) return "lead";
  return "work";
}

function initialsOf(name: string): string {
  return name
    .replace(/^(นาย|นางสาว|นาง)/, "")
    .trim()
    .slice(0, 2);
}

function actionsLabel(codes: readonly string[]): string {
  const labels: Readonly<Record<string, string>> =
    messages.groupScope.permissions;
  return [mc.unit.read, ...codes.map((code) => labels[code] ?? code)].join(
    " · ",
  );
}

function targetName(
  row: OrgUnitScopeRow,
  units: readonly OrgUnitNode[],
  peopleNames: ReadonlyMap<string, string>,
): string {
  if (row.targetOrgUnitId)
    return units.find((unit) => unit.id === row.targetOrgUnitId)?.name ?? "—";
  return peopleNames.get(row.targetUserId ?? "") ?? "—";
}

/** P1–P4 — the person's profile, inline in column 2 (approved mock, แบบ C). */
export function PersonPanel({
  member,
  unit,
  position,
  roles,
  units,
  scopes,
  peopleNames,
  canManageRoles,
  companyId,
  onChanged,
  onMove,
  onRemove,
  onEditScopes,
}: {
  readonly member: OrgMember;
  readonly unit: OrgUnitNode | null;
  readonly position: string | null;
  readonly roles: RoleRow[];
  readonly units: OrgUnitNode[];
  /** Per-person visibility grants of this member. */
  readonly scopes: OrgUnitScopeRow[];
  readonly peopleNames: ReadonlyMap<string, string>;
  readonly canManageRoles: boolean;
  readonly companyId: string;
  readonly onChanged: () => void;
  readonly onMove: () => void;
  readonly onRemove: () => void;
  readonly onEditScopes: () => void;
}) {
  const { message } = App.useApp();
  const held = new Set(member.roles.map((role) => role.id));
  const permissions = permissionsOfRoles([...held], roles);

  async function change(roleId: string, on: boolean) {
    const result = on
      ? await grantRole(member.id, { role_id: roleId, company_id: companyId })
      : await revokeRole(member.id, roleId);
    if (!result.ok) {
      void message.error(result.message);
      return;
    }
    onChanged();
  }

  const addable = roles.filter((role) => role.active && !held.has(role.id));
  const groupOrder: RoleGroup[] = ["work", "lead", "admin", "base"];

  return (
    <Card
      size="small"
      title={
        // P1
        <div className="flex flex-wrap items-center gap-2 py-1 font-normal">
          <Avatar size="small">{initialsOf(member.displayName)}</Avatar>
          <Text strong>{member.displayName}</Text>
          <Text type="secondary" className="text-sm">
            {[
              position,
              unit?.name,
              member.supervisor
                ? mc.person.head(member.supervisor.displayName)
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </div>
      }
      extra={
        <div className="flex items-center gap-1">
          <Button size="small" onClick={onMove}>
            {mc.person.move}
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [{ key: "remove", label: mc.person.remove, danger: true }],
              onClick: onRemove,
            }}
          >
            <Button
              size="small"
              type="text"
              icon={<MoreOutlined />}
              aria-label={messages.roleAdmin.more}
            />
          </Dropdown>
        </div>
      }
    >
      <div className="grid gap-5 md:grid-cols-3">
        {/* P2 */}
        <div className="flex min-w-0 flex-col gap-2">
          <Text type="secondary" className="text-xs">
            {mc.person.roles}
          </Text>
          <div className="flex flex-wrap gap-1">
            {member.roles.map((role) => (
              <Tag
                key={role.id}
                className="m-0!"
                closable={canManageRoles}
                onClose={(event) => {
                  event.preventDefault();
                  void change(role.id, false);
                }}
              >
                {role.name}
              </Tag>
            ))}
          </div>
          {canManageRoles && (
            <Select
              size="small"
              showSearch
              placeholder={mc.person.addRole}
              value={null}
              optionFilterProp="label"
              onChange={(roleId: string) => void change(roleId, true)}
              options={groupOrder
                .map((group) => ({
                  label: mc.person.groups[group],
                  options: addable
                    .filter((role) => groupOf(role) === group)
                    .map((role) => ({ value: role.id, label: role.name })),
                }))
                .filter((group) => group.options.length > 0)}
            />
          )}
        </div>

        {/* P3 */}
        <div className="flex min-w-0 flex-col gap-2">
          <Text type="secondary" className="text-xs">
            {mc.person.crmMenus}
          </Text>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
            {crmMenuEntries().map((entry) => {
              const seen = (entry.permissions ?? []).some((code) =>
                permissions.includes(code),
              );
              return (
                <li key={entry.href} className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className={`inline-block h-2 w-2 rounded-full ${
                      seen
                        ? "bg-[var(--app-primary)]"
                        : "border border-[var(--app-text-placeholder)]"
                    }`}
                  />
                  <span
                    className={
                      seen
                        ? ""
                        : "text-[var(--app-text-placeholder)] line-through"
                    }
                  >
                    {entry.label}
                  </span>
                </li>
              );
            })}
          </ul>
          <WhyNotSeen permissions={permissions} roles={roles} />
        </div>

        {/* P4 */}
        <div className="flex min-w-0 flex-col gap-2 text-sm">
          <Text type="secondary" className="text-xs">
            {mc.person.sees}
          </Text>
          <Text>
            {unit
              ? mc.person.selfAnd(
                  `${messages.org.unitKinds[unit.kind]} ${unit.name}`,
                )
              : mc.person.selfOnly}
          </Text>
          {scopes.map((row) => (
            <Text key={row.id}>
              {mc.person.perPerson(
                targetName(row, units, peopleNames),
                actionsLabel(row.permissions),
              )}
            </Text>
          ))}
          <Button
            size="small"
            type="link"
            className="self-start px-0!"
            onClick={onEditScopes}
          >
            {mc.person.edit}
          </Button>
          <Text type="secondary" className="mt-2 text-xs">
            {mc.person.overrides}
          </Text>
          {canManageRoles && (
            <PermissionOverridesSection key={member.id} userId={member.id} />
          )}
        </div>
      </div>
    </Card>
  );
}

/** U1–U3 — the selected unit, inline in column 2 (approved mock, กดที่แผนก). */
export function UnitPanel({
  unit,
  parent,
  members,
  units,
  scopes,
  peopleNames,
  onAddPerson,
  onEdit,
  onToggleActive,
  onDelete,
  onChangeHead,
  onPickPerson,
  onScopesSaved,
  onOpenRules,
}: {
  readonly unit: OrgUnitNode;
  readonly parent: OrgUnitNode | null;
  readonly members: OrgMember[];
  readonly units: OrgUnitNode[];
  /** What this unit may see of others. */
  readonly scopes: OrgUnitScopeRow[];
  readonly peopleNames: ReadonlyMap<string, string>;
  readonly onAddPerson: () => void;
  readonly onEdit: () => void;
  readonly onToggleActive: () => void;
  readonly onDelete: () => void;
  readonly onChangeHead: () => void;
  readonly onPickPerson: (memberId: string) => void;
  readonly onScopesSaved: (rows: OrgUnitScopeRow[]) => void;
  readonly onOpenRules: () => void;
}) {
  const { message } = App.useApp();
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [descendants, setDescendants] = useState(true);
  const [actions, setActions] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const roleCounts = new Map<string, { name: string; count: number }>();
  for (const member of members)
    for (const role of member.roles)
      roleCounts.set(role.id, {
        name: role.name,
        count: (roleCounts.get(role.id)?.count ?? 0) + 1,
      });

  const asInput = (row: OrgUnitScopeRow) => ({
    ...(row.targetOrgUnitId
      ? { target_org_unit_id: row.targetOrgUnitId }
      : { target_user_id: row.targetUserId ?? undefined }),
    include_descendants: row.includeDescendants,
    permissions: row.permissions,
  });

  async function save(next: ReturnType<typeof asInput>[]) {
    setSaving(true);
    const result = await replaceScopes("unit", unit.id, next);
    setSaving(false);
    if (!result.ok) {
      void message.error(result.message);
      return false;
    }
    onScopesSaved(result.data);
    return true;
  }

  return (
    <Card
      size="small"
      title={
        // U1
        <div className="flex flex-wrap items-center gap-2 py-1 font-normal">
          <Text strong>{unit.name}</Text>
          <Tag className="m-0!">{messages.org.unitKinds[unit.kind]}</Tag>
          <Text type="secondary" className="text-sm">
            {[
              mc.unit.code(unit.code),
              parent ? mc.unit.under(parent.name) : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </div>
      }
      extra={
        <div className="flex items-center gap-1">
          <Button size="small" onClick={onAddPerson}>
            {mc.unit.addPerson}
          </Button>
          <Button size="small" onClick={onEdit}>
            {mc.unit.edit}
          </Button>
          <Dropdown
            trigger={["click"]}
            menu={{
              items: [
                {
                  key: "active",
                  label: unit.active
                    ? messages.org.deactivateTeam
                    : messages.org.activateTeam,
                },
                { key: "delete", label: messages.org.deleteTeam, danger: true },
              ],
              onClick: ({ key }) =>
                key === "delete" ? onDelete() : onToggleActive(),
            }}
          >
            <Button
              size="small"
              type="text"
              icon={<MoreOutlined />}
              aria-label={messages.roleAdmin.more}
            />
          </Dropdown>
        </div>
      }
    >
      <div className="grid gap-5 md:grid-cols-2">
        {/* U2 */}
        <div className="flex min-w-0 flex-col gap-2 text-sm">
          <Text type="secondary" className="text-xs">
            {mc.unit.head}
          </Text>
          <div className="flex items-center gap-2">
            {unit.managerDisplayName ? (
              <>
                <Avatar size="small">
                  {initialsOf(unit.managerDisplayName)}
                </Avatar>
                <Text>{unit.managerDisplayName}</Text>
              </>
            ) : (
              <Text type="secondary">{mc.unit.noHead}</Text>
            )}
            <Button size="small" type="link" onClick={onChangeHead}>
              {mc.unit.changeHead}
            </Button>
          </div>

          <Text type="secondary" className="mt-2 text-xs">
            {mc.unit.members(members.length)}
          </Text>
          {members.length > 0 && (
            <ul className="max-h-[17rem] divide-y divide-[var(--app-border-soft)] overflow-y-auto rounded border border-[var(--app-border-soft)]">
              {members.map((member) => (
                <li key={member.id}>
                  <button
                    type="button"
                    className="grid w-full cursor-pointer grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-3 border-0 bg-transparent px-2 py-1.5 text-left hover:bg-black/5"
                    onClick={() => onPickPerson(member.id)}
                  >
                    <span className="truncate text-xs text-[var(--app-text-muted)] tabular-nums">
                      {member.employeeId ?? "—"}
                    </span>
                    <span className="truncate text-[var(--app-primary)]">
                      {member.displayName}
                      {member.id === unit.managerUserId && (
                        <span className="ml-1.5 text-xs text-[var(--app-text-muted)]">
                          {mc.headMark}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <a href="?tab=people" className="text-sm">
            {mc.unit.manageInPeople}
          </a>

          <Text type="secondary" className="mt-2 text-xs">
            {mc.unit.rolesHeld}
          </Text>
          <div className="flex flex-wrap gap-1">
            {[...roleCounts.values()].map((role) => (
              <Tag key={role.name} className="m-0!">
                {role.name} {role.count}
              </Tag>
            ))}
          </div>
        </div>

        {/* U3 */}
        <div className="flex min-w-0 flex-col gap-2 text-sm">
          <Text type="secondary" className="text-xs">
            {mc.unit.sees}
          </Text>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="bg-[var(--app-bg)] text-left text-xs text-[var(--app-text-muted)]">
                <th className="px-2 py-1 font-normal">{mc.unit.target}</th>
                <th className="px-2 py-1 font-normal">{mc.unit.descendants}</th>
                <th className="px-2 py-1 font-normal">{mc.unit.actions}</th>
                <th className="w-6" />
              </tr>
            </thead>
            <tbody>
              {scopes.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-2 py-2 text-[var(--app-text-muted)]"
                  >
                    {mc.unit.noTargets}
                  </td>
                </tr>
              )}
              {scopes.map((row) => (
                <tr key={row.id} className="border-t border-black/5">
                  <td className="px-2 py-1">
                    {targetName(row, units, peopleNames)}
                  </td>
                  <td className="px-2 py-1">
                    <Checkbox checked={row.includeDescendants} disabled />
                  </td>
                  <td className="px-2 py-1">
                    <div className="flex flex-wrap gap-1">
                      {actionsLabel(row.permissions)
                        .split(" · ")
                        .map((label) => (
                          <Tag key={label} className="m-0!">
                            {label}
                          </Tag>
                        ))}
                    </div>
                  </td>
                  <td className="px-1 py-1">
                    <Button
                      size="small"
                      type="text"
                      aria-label={messages.groupScope.remove}
                      disabled={saving}
                      icon={<CloseOutlined />}
                      onClick={() =>
                        void save(
                          scopes
                            .filter((each) => each.id !== row.id)
                            .map(asInput),
                        )
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {adding ? (
            <div className="flex flex-col gap-2 rounded-md border border-black/10 p-2">
              <Select
                size="small"
                showSearch
                optionFilterProp="label"
                placeholder={mc.unit.target}
                value={target ?? undefined}
                onChange={(value: string) => setTarget(value)}
                options={units
                  .filter((each) => each.id !== unit.id)
                  .map((each) => ({ value: each.id, label: each.name }))}
              />
              <Checkbox
                checked={descendants}
                onChange={(event) => setDescendants(event.target.checked)}
              >
                {mc.unit.descendants}
              </Checkbox>
              <Select
                size="small"
                mode="multiple"
                placeholder={messages.groupScope.permissionsPlaceholder}
                value={actions}
                onChange={setActions}
                options={SCOPE_PERMISSIONS.map((code) => ({
                  value: code,
                  label: messages.groupScope.permissions[code] ?? code,
                }))}
              />
              <div className="flex justify-end gap-2">
                <Button size="small" onClick={() => setAdding(false)}>
                  {mc.unit.cancel}
                </Button>
                <Button
                  size="small"
                  type="primary"
                  disabled={!target}
                  loading={saving}
                  onClick={async () => {
                    if (!target) return;
                    const ok = await save([
                      ...scopes.map(asInput),
                      {
                        target_org_unit_id: target,
                        include_descendants: descendants,
                        permissions: actions,
                      },
                    ]);
                    if (ok) {
                      setAdding(false);
                      setTarget(null);
                      setActions([]);
                    }
                  }}
                >
                  {mc.unit.save}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              size="small"
              type="link"
              className="self-start px-0!"
              onClick={() => setAdding(true)}
            >
              {mc.unit.addTarget}
            </Button>
          )}

          <Text type="secondary" className="text-xs">
            {mc.unit.ceiling} ·{" "}
            <button
              type="button"
              className="cursor-pointer border-0 bg-transparent p-0 text-[var(--app-primary)] underline"
              onClick={onOpenRules}
            >
              {mc.unit.rules}
            </button>
          </Text>
        </div>
      </div>
    </Card>
  );
}
