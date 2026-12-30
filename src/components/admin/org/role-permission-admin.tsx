"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { DownOutlined, MoreOutlined, RightOutlined } from "@ant-design/icons";
import {
  Alert,
  App,
  Button,
  Card,
  Drawer,
  Dropdown,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
} from "antd";
import Text from "antd/es/typography/Text";
import Paragraph from "antd/es/typography/Paragraph";
import {
  createRole,
  fetchRoleAudit,
  fetchRoleHolders,
  grantRole,
  revokeRole,
  searchUsers,
  updateRole,
} from "@/lib/api/client-roles";
import type {
  AuditLogRow,
  KeycloakRoleMappingRow,
  OrgUnitNode,
  PermissionRow,
  RoleHolder,
  RoleRow,
} from "@/lib/api/types";
import { messages } from "@/lib/messages";
import { ORG_UNIT_LEVELS } from "@/lib/org/org-levels";
import { SearchSelect } from "@/components/ui/search-select";
import { RolePermissionMatrix } from "./role-permission-matrix";
import { RolePreviewPanel } from "./role-preview-panel";
import { adminApi } from "@/lib/api/client";
import type { OrgMember } from "@/lib/api/types";

/**
 * §5.4 guardrail 1 — the permissions a role holding `admin.*` may not have.
 *
 * Mirrored here only to grey out the boxes and say why. The rule is enforced
 * by the backend (`assertSeparationOfDuties`), which answers 422 to a direct
 * API call; this constant going stale would make the screen misleading, never
 * unsafe.
 */
const FORBIDDEN_WITH_ADMIN = ["request.sensitive.read"];

/**
 * The levels a role's view may start at, widest first — the chart's five, in
 * chart order rather than the enum's declaration order, which puts ทีม last.
 */
const VISIBILITY_LEVELS: readonly OrgUnitNode["kind"][] = ORG_UNIT_LEVELS;

/**
 * §16 A4's columns, by permission module.
 *
 * The order and the labels are decided here; **what is shown is not.** Every
 * permission `GET /admin/permissions` answers reaches a column, because the
 * previous version iterated over this list instead of over the catalog and
 * silently dropped all nine `crm.*` — nobody could grant them, and the whole
 * CRM menu stayed invisible.
 */
const GROUPS = [
  {
    key: "request",
    modules: ["request"],
    label: messages.roleAdmin.groups.request,
  },
  {
    key: "approvalReport",
    modules: ["approval", "report", "user", "notification"],
    label: messages.roleAdmin.groups.approvalReport,
  },
  // c360 = แท็บหน้าลูกค้า แสดงเป็นปุ่มใต้แถว "ลูกค้า" ในหมวดเดียวกัน
  { key: "crm", modules: ["crm", "c360"], label: messages.roleAdmin.groups.crm },
  { key: "agent", modules: ["agent"], label: messages.roleAdmin.groups.agent },
  {
    key: "presales",
    modules: ["presales"],
    label: messages.roleAdmin.groups.presales,
  },
  {
    key: "pm",
    modules: ["pm", "delivery"],
    label: messages.roleAdmin.groups.pm,
  },
  {
    key: "service",
    modules: ["service"],
    label: messages.roleAdmin.groups.service,
  },
  {
    key: "pricing",
    modules: ["pricing"],
    label: messages.roleAdmin.groups.pricing,
  },
  {
    key: "disbursement",
    modules: ["disbursement"],
    label: messages.roleAdmin.groups.disbursement,
  },
  {
    key: "legal",
    modules: ["legal", "esign"],
    label: messages.roleAdmin.groups.legal,
  },
  { key: "hr", modules: ["hr"], label: messages.roleAdmin.groups.hr },
  {
    key: "coordination",
    modules: ["coordination"],
    label: messages.roleAdmin.groups.coordination,
  },
  { key: "kb", modules: ["kb"], label: messages.roleAdmin.groups.kb },
  {
    key: "adminAudit",
    modules: ["admin", "audit"],
    label: messages.roleAdmin.groups.adminAudit,
  },
] as const;

/** Where a module nobody has placed yet lands, rather than off the screen. */
const OTHER_GROUP = {
  key: "other",
  label: messages.roleAdmin.groups.other,
} as const;

interface PermissionColumn {
  readonly key: string;
  readonly label: string;
  readonly rows: readonly PermissionRow[];
}

/**
 * The catalog split into columns — known modules in {@link GROUPS} order, and
 * anything else in one trailing column.
 */
function columnsFor(
  permissions: readonly PermissionRow[],
): readonly PermissionColumn[] {
  // AUTH-06 — สิทธิ์ของบัญชีบริการออกให้กุญแจที่หน้า "กุญแจ API" ไม่ใช่ให้คน และ
  // backend ปฏิเสธ role ที่ถือมันแล้ว (`assertHumanPermissions`) การแสดงช่องที่ติ๊ก
  // แล้วบันทึกไม่ได้คือการเชิญให้คนลองแล้วเจอ 422
  //
  // กรองด้วย `type` ไม่ใช่ชื่อ module: module เป็นที่เก็บ `type` เป็นคำตอบ
  // P5: `system.*` belongs to system roles (/system/roles); a company role holding it is a 422.
  const human = permissions.filter(
    (permission) =>
      permission.type !== "service" && permission.module !== "system",
  );

  const placed = new Set<string>(GROUPS.flatMap((group) => [...group.modules]));

  const known = GROUPS.map((group) => ({
    key: group.key,
    label: group.label,
    rows: human.filter((permission) =>
      (group.modules as readonly string[]).includes(permission.module),
    ),
  }));

  // ยังต้องมี: module ของ *คน* ตัวใหม่ที่ยังไม่มีใครจัดกลุ่มต้องไม่หายไปจากหน้าจอ
  // เหมือนตอนที่ `crm.*` ทั้งเก้าตัวหายไปโดยไม่มีใครเห็น
  const rest = human.filter((permission) => !placed.has(permission.module));

  return [...known, { ...OTHER_GROUP, rows: rest }].filter(
    (column) => column.rows.length > 0,
  );
}

/** `23 ส.ค.` — the date form §16 A4 uses in its change list. */
function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
  });
}

interface Props {
  readonly roles: RoleRow[];
  readonly permissions: PermissionRow[];
  readonly mappings: KeycloakRoleMappingRow[];
  readonly companyName: string;
  readonly companyId: string;
  readonly initialHolders: RoleHolder[];
  readonly initialAudit: AuditLogRow[];
  /** Units, for adding a whole unit's people to a role at once. */
  readonly units: OrgUnitNode[];
  /** Keycloak Mapping, kept behind ⋯ — Keycloak grants nothing since 29 ก.ย. 2569. */
  readonly keycloakPanel: ReactNode;
}

/**
 * Screen §16 A4 — Role และ Permission.
 *
 * The division of labour this screen exists to make visible: **who** is in a
 * role is decided in Keycloak (ROLE-03), **what** the role may do is decided
 * here. Getting that backwards is the mistake the banner and the badges are
 * there to prevent — an admin who unbinds someone here would find them back
 * on their next login.
 */
export function RolePermissionAdmin({
  roles: initialRoles,
  permissions,
  mappings,
  companyName,
  companyId,
  initialHolders,
  initialAudit,
  units,
  keycloakPanel,
}: Props) {
  // antd's `message` from context, so it inherits the app theme.
  const { message } = App.useApp();
  const [roles, setRoles] = useState(initialRoles);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialRoles[0]?.id ?? null,
  );
  const [checked, setChecked] = useState<string[]>(
    initialRoles[0]?.permissions.map((p) => p.permissionCode) ?? [],
  );
  const [level, setLevel] = useState<OrgUnitNode["kind"] | null>(
    initialRoles[0]?.visibilityLevel ?? null,
  );
  const [holders, setHolders] = useState(initialHolders);
  const [audit, setAudit] = useState(initialAudit);
  const [panelsLoading, setPanelsLoading] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);

  /**
   * The role the newest click asked for.
   *
   * A ref rather than the state above because `refreshPanels` closes over the
   * value it read when it started, and the whole point is to compare against
   * what is current when it finishes.
   */
  const selectedIdRef = useRef<string | null>(initialRoles[0]?.id ?? null);
  const [creating, setCreating] = useState(false);
  const [binding, setBinding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = roles.find((role) => role.id === selectedId) ?? null;
  const holdsAdmin = checked.some((code) => code.startsWith("admin."));
  const columns = useMemo(() => columnsFor(permissions), [permissions]);
  const [query, setQuery] = useState("");
  // ทุกหมวดพับไว้ก่อน: เปิดหน้ามาเห็นทั้งบทบาทในจอเดียว แล้วกางเฉพาะหมวดที่จะแก้
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [keycloakOpen, setKeycloakOpen] = useState(false);
  const labels: Readonly<Record<string, string>> =
    messages.roleAdmin.permission;

  function toggleGroup(key: string) {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  // ค้นหาด้วยชื่อหน้าจอหรือรหัส — 60 แถวหาด้วยตาไม่ทัน
  const matches = (code: string) => {
    const term = query.trim().toLowerCase();
    return (
      !term ||
      code.toLowerCase().includes(term) ||
      (labels[code] ?? "").toLowerCase().includes(term)
    );
  };

  function mappedRole(roleId: string): string | null {
    return (
      mappings.find((mapping) => mapping.roleId === roleId)?.keycloakRole ??
      null
    );
  }

  async function select(role: RoleRow) {
    setSelectedId(role.id);
    selectedIdRef.current = role.id;
    setChecked(role.permissions.map((p) => p.permissionCode));
    setLevel(role.visibilityLevel);
    setError(null);

    await refreshPanels(role.id);
  }

  /**
   * Holders and history belong to one role, so they are fetched on the click
   * rather than pre-loaded for every row — the left list grows with each role
   * an admin adds, and only one panel is ever on screen.
   *
   * A failure is **said**, not swallowed. Leaving the previous panel in place
   * silently is worse than an empty one: the heading names the role that was
   * just clicked while the list underneath still belongs to the last one, so
   * the screen reads as "these people hold this role" and is wrong.
   */
  async function refreshPanels(roleId: string) {
    setPanelsLoading(true);

    const [holderResult, auditResult] = await Promise.all([
      fetchRoleHolders(roleId),
      fetchRoleAudit(roleId),
    ]);

    setPanelsLoading(false);

    // Only the newest click may write. Clicking down the list faster than the
    // network answers is normal, and a slow response for a role the admin has
    // already left must not be painted over the newer one.
    if (roleId !== selectedIdRef.current) return;

    if (holderResult.ok) {
      setHolders(holderResult.data);
      setPanelError(null);
    } else {
      setHolders([]);
      setPanelError(holderResult.message);
    }

    if (auditResult.ok) setAudit(auditResult.data.data);
    else setAudit([]);
  }

  function toggle(code: string, on: boolean) {
    setChecked((current) =>
      on ? [...current, code] : current.filter((entry) => entry !== code),
    );
  }

  async function save() {
    if (!selected) return;

    setBusy(true);
    setError(null);

    /*
      The level goes with the permissions, always — this panel is the one place
      that shows it, so what is on screen is what the role should end up with.
      `null` clears it, which is why it is sent rather than omitted.
    */
    const result = await updateRole(selected.id, {
      permissions: checked,
      visibility_level: level,
    });

    if (result.ok) {
      setRoles((current) =>
        current.map((role) =>
          role.id === selected.id
            ? {
                ...role,
                permissions: checked.map((code) => ({ permissionCode: code })),
                visibilityLevel: level,
              }
            : role,
        ),
      );
      void message.success(messages.roleAdmin.saved);
      await refreshPanels(selected.id);
    } else setError(result.message);

    setBusy(false);
  }

  async function toggleActive() {
    if (!selected) return;

    setBusy(true);
    const result = await updateRole(selected.id, { active: !selected.active });

    if (result.ok) {
      setRoles((current) =>
        current.map((role) =>
          role.id === selected.id ? { ...role, active: !role.active } : role,
        ),
      );
    } else setError(result.message);

    setBusy(false);
  }

  async function revoke(holder: RoleHolder) {
    if (!selected) return;

    setBusy(true);
    const result = await revokeRole(holder.userId, selected.id);

    if (result.ok) {
      setHolders((current) =>
        current.filter((entry) => entry.userId !== holder.userId),
      );
      setRoles((current) =>
        current.map((role) =>
          role.id === selected.id
            ? { ...role, _count: { users: Math.max(role._count.users - 1, 0) } }
            : role,
        ),
      );
      void message.success(messages.roleAdmin.revoked);
      await refreshPanels(selected.id);
    } else setError(result.message);

    setBusy(false);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,1fr)]">
      <Card
        title={messages.roleAdmin.listTitle(roles.length)}
        extra={
          <Space size={4}>
            <Dropdown
              trigger={["click"]}
              menu={{
                items: [
                  { key: "keycloak", label: messages.roleAdmin.keycloakMenu },
                ],
                onClick: () => setKeycloakOpen(true),
              }}
            >
              <Button
                size="small"
                type="text"
                icon={<MoreOutlined />}
                aria-label={messages.roleAdmin.more}
              />
            </Dropdown>
            <Button size="small" onClick={() => setCreating(true)}>
              {messages.roleAdmin.newRole}
            </Button>
          </Space>
        }
      >
        {roles.length ? (
          <ul className="divide-y divide-black/5">
            {roles.map((role) => (
              <li key={role.id}>
                <button
                  type="button"
                  onClick={() => void select(role)}
                  className={`w-full cursor-pointer rounded px-2 py-2 text-left hover:bg-black/5 ${
                    role.id === selectedId ? "bg-black/5 font-medium" : ""
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{role.name}</span>
                    {!role.isSystem || !role.active ? (
                      <Tag color={role.active ? "green" : "default"}>
                        {role.active
                          ? messages.roleAdmin.active
                          : messages.roleAdmin.inactive}
                      </Tag>
                    ) : null}
                  </span>
                  <Text type="secondary" className="block text-xs">
                    {role.code === "employee"
                      ? messages.roleAdmin.everyone(role._count.users)
                      : messages.roleAdmin.holders(role._count.users)}
                  </Text>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Card>

      <Card
        title={
          selected ? (
            <span className="flex flex-wrap items-center gap-2">
              {messages.roleAdmin.edit(selected.name)}
              <Tag>{messages.roleAdmin.company(companyName)}</Tag>
            </span>
          ) : (
            messages.roleAdmin.selectFirst
          )
        }
        extra={
          selected && (
            <Space size="small" wrap>
              <Tooltip title={messages.roleAdmin.deletableNote}>
                <Tag>
                  {messages.roleAdmin.undeletable(selected._count.users)}
                </Tag>
              </Tooltip>
              <Popconfirm
                title={messages.roleAdmin.confirmDisable}
                disabled={!selected.active}
                onConfirm={() => void toggleActive()}
              >
                <Button
                  size="small"
                  onClick={
                    selected.active ? undefined : () => void toggleActive()
                  }
                >
                  {selected.active
                    ? messages.roleAdmin.disable
                    : messages.roleAdmin.enable}
                </Button>
              </Popconfirm>
              <Button
                size="small"
                type="primary"
                loading={busy}
                onClick={() => void save()}
              >
                {messages.roleAdmin.save}
              </Button>
            </Space>
          )
        }
      >
        {!selected ? (
          <Empty description={messages.roleAdmin.selectFirst} />
        ) : (
          <Space orientation="vertical" size="middle" className="flex">
            {error && <Alert type="error" showIcon title={error} />}

            <Alert
              type="info"
              showIcon
              title={messages.roleAdmin.membershipNote(mappedRole(selected.id))}
            />

            <div>
              <Text strong className="text-xs tracking-wide">
                {messages.roleAdmin.visibilityLevel}
              </Text>

              <div className="mt-2">
                <SearchSelect
                  value={level}
                  onChange={(value?: OrgUnitNode["kind"]) =>
                    setLevel(value ?? null)
                  }
                  allowClear
                  style={{ width: 260 }}
                  placeholder={messages.roleAdmin.visibilityLevelNone}
                  options={VISIBILITY_LEVELS.map((value) => ({
                    value,
                    label: messages.roleAdmin.visibilityLevelOf(
                      messages.org.unitKinds[value],
                    ),
                  }))}
                />
              </div>

              <Paragraph type="secondary" className="mt-2! mb-0! text-xs">
                {messages.roleAdmin.visibilityLevelHint}
              </Paragraph>

              {level && (
                <Paragraph type="secondary" className="mt-1! mb-0! text-xs">
                  {messages.roleAdmin.visibilityLevelUnreachable}
                </Paragraph>
              )}
            </div>

            <Paragraph type="secondary" className="mb-0! text-xs">
              {messages.roleAdmin.serviceScopeHint}
            </Paragraph>

            <Input.Search
              allowClear
              placeholder={messages.roleAdmin.searchPermissions}
              onChange={(event) => setQuery(event.target.value)}
            />

            <div className="divide-y divide-[var(--app-border-soft)] rounded-lg border border-[var(--app-border-soft)]">
              {columns.map((group) => {
                const rows = group.rows.filter((permission) =>
                  matches(permission.code),
                );
                if (!rows.length) return null;

                const held = group.rows.filter((permission) =>
                  checked.includes(permission.code),
                ).length;
                // a search opens every group it found something in
                const open = query.trim() !== "" || openGroups.has(group.key);

                return (
                  <section key={group.key}>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleGroup(group.key)}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-[var(--app-surface-sunken)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--app-primary)]"
                    >
                      {open ? (
                        <DownOutlined aria-hidden className="text-xs text-[var(--app-text-muted)]" />
                      ) : (
                        <RightOutlined aria-hidden className="text-xs text-[var(--app-text-muted)]" />
                      )}
                      <Text strong className="flex-1">
                        {group.label}
                      </Text>
                      <Text
                        type="secondary"
                        className={`text-xs tabular-nums ${held ? "text-[var(--app-primary)]!" : ""}`}
                      >
                        {messages.roleAdmin.groupCount(held, group.rows.length)}
                      </Text>
                    </button>

                    {open && (
                      <div className="px-3 pb-3">
                        <RolePermissionMatrix
                          codes={rows.map((permission) => permission.code)}
                          checked={checked}
                          isForbidden={(code) =>
                            holdsAdmin && FORBIDDEN_WITH_ADMIN.includes(code)
                          }
                          onToggle={toggle}
                        />

                        {group.key === "adminAudit" && holdsAdmin && (
                          <Paragraph
                            type="secondary"
                            className="mt-2! mb-0! text-xs"
                          >
                            {messages.roleAdmin.adminLocked}
                          </Paragraph>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          </Space>
        )}
      </Card>

      <div className="space-y-4">
        {selected && <RolePreviewPanel permissions={checked} />}
        <Card
          title={messages.roleAdmin.holdersTitle(holders.length)}
          extra={
            selected && (
              <Button size="small" onClick={() => setBinding(true)}>
                {messages.roleAdmin.bindManually}
              </Button>
            )
          }
        >
          {panelError && (
            <Alert
              type="error"
              showIcon
              className="mb-3!"
              title={messages.common.loadError}
              description={panelError}
            />
          )}

          {panelsLoading ? (
            <Spin />
          ) : holders.length ? (
            <ul className="divide-y divide-black/5">
              {holders.map((holder) => (
                <li
                  key={holder.userId}
                  className="flex items-center justify-between gap-2 py-2 text-sm"
                >
                  <span className="min-w-0 truncate">{holder.displayName}</span>

                  <span className="flex shrink-0 items-center gap-2">
                    <Tag color={holder.source === "MANUAL" ? "orange" : "blue"}>
                      {holder.source === "MANUAL"
                        ? messages.roleAdmin.manual
                        : messages.roleAdmin.fromKeycloak}
                    </Tag>

                    {holder.source === "MANUAL" ? (
                      <Popconfirm
                        title={messages.roleAdmin.confirmRevoke}
                        onConfirm={() => void revoke(holder)}
                      >
                        <Button size="small" type="link" danger disabled={busy}>
                          {messages.roleAdmin.revoke}
                        </Button>
                      </Popconfirm>
                    ) : (
                      <Tooltip title={messages.roleAdmin.keycloakNotRevocable}>
                        <Text type="secondary" className="text-xs">
                          —
                        </Text>
                      </Tooltip>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty description={messages.roleAdmin.noHolders} />
          )}
        </Card>

        <Card title={messages.roleAdmin.recentTitle} size="small">
          {audit.length ? (
            <ul className="space-y-2">
              {audit.map((entry) => (
                <li key={entry.id} className="text-xs">
                  <Text>{entry.eventType}</Text>{" "}
                  <Text type="secondary">
                    — {entry.actorUsername ?? "system"} ·{" "}
                    {shortDate(entry.createdAt)}
                  </Text>
                </li>
              ))}
            </ul>
          ) : (
            <Text type="secondary" className="text-xs">
              {messages.roleAdmin.recentEmpty}
            </Text>
          )}

          <Paragraph type="secondary" className="mt-3! mb-0! text-xs">
            {messages.roleAdmin.auditNote}
          </Paragraph>
        </Card>
      </div>

      <Drawer
        open={keycloakOpen}
        onClose={() => setKeycloakOpen(false)}
        size="large"
        title={messages.roleAdmin.keycloakMenu}
      >
        {keycloakPanel}
      </Drawer>

      {selected && (
        <BindUserDialog
          open={binding}
          roleId={selected.id}
          companyId={companyId}
          units={units}
          boundUserIds={holders.map((holder) => holder.userId)}
          onClose={() => setBinding(false)}
          onBound={(added) => {
            setBinding(false);
            setRoles((current) =>
              current.map((role) =>
                role.id === selected.id
                  ? { ...role, _count: { users: role._count.users + added } }
                  : role,
              ),
            );
            void refreshPanels(selected.id);
          }}
        />
      )}

      <NewRoleDialog
        open={creating}
        companyId={companyId}
        onClose={() => setCreating(false)}
        onCreated={(role) => {
          setRoles((current) => [...current, role]);
          setCreating(false);
          void select(role);
        }}
      />
    </div>
  );
}

/**
 * A new role starts with no permissions at all.
 *
 * The alternative — copying a sensible default — is how a role quietly ends up
 * granting more than whoever created it intended. An empty role can do nothing
 * until someone ticks a box and can explain why.
 */
function NewRoleDialog({
  open,
  companyId,
  onClose,
  onCreated,
}: {
  open: boolean;
  companyId: string;
  onClose: () => void;
  onCreated: (role: RoleRow) => void;
}) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);

    const result = await createRole({
      code: code.trim().toLowerCase(),
      name: name.trim(),
      permissions: [],
      company_id: companyId,
    });

    setBusy(false);

    if (result.ok) {
      setCode("");
      setName("");
      onCreated({ ...result.data, _count: { users: 0 } });
    } else setError(result.message);
  }

  return (
    <Modal
      open={open}
      title={messages.roleAdmin.newRoleTitle}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={busy}
      okButtonProps={{ disabled: !code.trim() || !name.trim() }}
    >
      {error && <Alert type="error" showIcon title={error} className="mb-3!" />}

      <Space orientation="vertical" className="flex">
        <label className="block">
          <Text strong>{messages.roleAdmin.code}</Text>
          <Input
            className="mt-1"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="sales_support"
          />
          <Text type="secondary" className="text-xs">
            {messages.roleAdmin.codeHint}
          </Text>
        </label>

        <label className="block">
          <Text strong>{messages.roleAdmin.name}</Text>
          <Input
            className="mt-1"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="ทีมสนับสนุนการขาย"
          />
        </label>
      </Space>
    </Modal>
  );
}

/**
 * The emergency hand-binding §5.4 allows when waiting for Keycloak is not an
 * option ("กรณีเร่งด่วน").
 *
 * The list comes from `GET /users`, which is scope-filtered, so an admin can
 * only bind someone already inside their own reach. People who already hold
 * the role are filtered out rather than shown greyed: re-binding is a no-op
 * the API would reject, and offering it invites the question of what happened.
 */
function BindUserDialog({
  open,
  roleId,
  companyId,
  units,
  boundUserIds,
  onClose,
  onBound,
}: {
  open: boolean;
  roleId: string;
  companyId: string;
  units: OrgUnitNode[];
  boundUserIds: string[];
  onClose: () => void;
  /** How many people actually got the role. */
  onBound: (added: number) => void;
}) {
  const [mode, setMode] = useState<"person" | "unit">("person");
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<
    { id: string; username: string; displayName: string }[]
  >([]);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [members, setMembers] = useState<OrgMember[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);

  async function look() {
    setBusy(true);
    setError(null);

    const result = await searchUsers(term);

    if (result.ok) {
      setFound(
        result.data.data.filter((user) => !boundUserIds.includes(user.id)),
      );
    } else setError(result.message);

    setBusy(false);
  }

  async function bind(userId: string) {
    setBusy(true);
    setError(null);

    const result = await grantRole(userId, {
      role_id: roleId,
      company_id: companyId,
    });

    setBusy(false);

    if (result.ok) {
      setTerm("");
      setFound([]);
      onBound(1);
    } else setError(result.message);
  }

  async function pickUnit(next: string) {
    setUnitId(next);
    setFailures([]);
    setBusy(true);
    const result = await adminApi<OrgMember[]>(`org-units/${next}/members`);
    setBusy(false);
    if (result.ok) setMembers(result.data);
    else setError(result.message);
  }

  const fresh = members.filter((member) => !boundUserIds.includes(member.id));

  async function bindUnit() {
    setBusy(true);
    setError(null);
    const failed: string[] = [];
    let added = 0;
    for (const member of fresh) {
      const result = await grantRole(member.id, {
        role_id: roleId,
        company_id: companyId,
      });
      if (result.ok) added += 1;
      else
        failed.push(
          messages.org.people.failedFor(member.displayName, result.message),
        );
    }
    setBusy(false);
    setFailures(failed);
    if (!failed.length) {
      setUnitId(null);
      setMembers([]);
    }
    if (added) onBound(added);
  }

  return (
    <Modal
      open={open}
      title={messages.roleAdmin.bindManually}
      onCancel={onClose}
      footer={null}
    >
      {error && <Alert type="error" showIcon title={error} className="mb-3!" />}
      {failures.length > 0 && (
        <Alert
          type="warning"
          showIcon
          className="mb-3!"
          title={messages.org.people.done(
            fresh.length - failures.length,
            fresh.length,
          )}
          description={
            <ul className="m-0 list-disc pl-4">
              {failures.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          }
        />
      )}

      <Space orientation="vertical" className="flex">
        <Segmented
          value={mode}
          onChange={(value) => setMode(value as "person" | "unit")}
          options={[
            { value: "person", label: messages.roleAdmin.bindPerson },
            { value: "unit", label: messages.roleAdmin.bindUnit },
          ]}
        />

        {mode === "person" ? (
          <>
            <Input.Search
              value={term}
              placeholder={messages.users.searchPlaceholder}
              loading={busy}
              onChange={(event) => setTerm(event.target.value)}
              onSearch={() => void look()}
            />

            {found.length ? (
              <ul className="divide-y divide-black/5">
                {found.map((user) => (
                  <li
                    key={user.id}
                    className="flex items-center justify-between gap-2 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {user.displayName}{" "}
                      <Text type="secondary" className="text-xs">
                        {user.username}
                      </Text>
                    </span>
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={() => void bind(user.id)}
                    >
                      {messages.org.addRole}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <>
            <Select
              showSearch
              className="w-full"
              optionFilterProp="label"
              placeholder={messages.org.people.pickUnit}
              value={unitId ?? undefined}
              onChange={(value: string) => void pickUnit(value)}
              options={units.map((unit) => ({
                value: unit.id,
                label: unit.name,
              }))}
            />
            {unitId && (
              <Text type="secondary" className="text-xs">
                {messages.org.people.plan(
                  fresh.length,
                  members.length - fresh.length,
                )}
              </Text>
            )}
            <Button
              type="primary"
              disabled={!unitId || fresh.length === 0}
              loading={busy}
              onClick={() => void bindUnit()}
            >
              {messages.roleAdmin.bindUnitAction(fresh.length)}
            </Button>
          </>
        )}
      </Space>
    </Modal>
  );
}
