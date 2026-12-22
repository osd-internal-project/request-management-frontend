import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, Button, Tag } from "antd";
import Title from "antd/es/typography/Title";
import Text from "antd/es/typography/Text";
import { LineLinkSection } from "@/components/notifications/line-link-card";
import { ContactCard } from "@/components/profile/contact-card";
import { tenure, thaiDate, thaiDateTime } from "@/components/profile/format";
import { Ledger, LedgerRow, Panel, Section } from "@/components/profile/panel";
import { ProfileIdCard } from "@/components/profile/profile-id-card";
import type { Employee } from "@/components/hr/employee-types";
import { apiGet } from "@/lib/api/core";
import {
  getLineLink,
  getNotificationPreferences,
} from "@/lib/api/notifications";
import type { AvatarStatus, MyProfile } from "@/lib/api/profile";
import { messages } from "@/lib/messages";
import { ROUTES, SESSION_EXPIRED_PATH } from "@/lib/routes";
import { getSession } from "@/lib/session";

const m = messages.profile;
const mh = messages.hr.employees;

/**
 * โปรไฟล์ของฉัน — everyone's own page, from the avatar menu. Login only, no
 * permission: every route behind it is `@Authenticated()` and acts on the
 * caller's own rows.
 *
 * Two kinds of fact share this page. The picture, name, email and numbers are
 * the person's and the same in every company; LINE, notifications, unit, roles
 * and the HR record belong to the active company and change with the switcher.
 * `?line=` is what the LINE Login callback redirects back with.
 */
export default async function MyProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ line?: string }>;
}) {
  const [session, query, me, employee, line, preferences, avatar] =
    await Promise.all([
      getSession(),
      searchParams,
      apiGet<MyProfile>("/users/me"),
      apiGet<Employee>("/hr/employees/me"),
      getLineLink(),
      getNotificationPreferences(),
      apiGet<AvatarStatus>("/profile/avatar"),
    ]);
  if (!session) redirect(SESSION_EXPIRED_PATH);

  const company = session.companies.find(
    (item) => item.id === session.active_company_id,
  );
  const companyName = company?.name ?? "";
  // The HR record is the fuller source; the user row stands in when HR's
  // endpoint refuses (no membership yet), so the card is never blank.
  const person = employee.ok ? employee.data : null;
  const row = me.ok ? me.data : null;
  const startWork = person?.startWork ?? row?.startWork ?? null;
  const worked = tenure(startWork);
  const hr = person?.profile.saved ? person : null;
  const lineState = line.ok ? line.data : null;

  return (
    <div className="flex max-w-[1040px] flex-col gap-4">
      <Title level={4} className="mb-0!">
        {m.title}
      </Title>

      {session.user.pending_org_assignment && (
        <Alert
          type="warning"
          showIcon
          title={m.pendingTitle}
          description={m.pendingBody}
        />
      )}

      <ProfileIdCard
        facts={{
          displayName: session.user.display_name,
          position: person?.position ?? row?.position ?? null,
          employeeId: person?.employeeId ?? row?.employeeId ?? null,
          orgUnit: person?.orgUnit?.name ?? null,
          supervisor: person?.supervisor?.displayName ?? null,
          startWork: thaiDate(startWork),
          tenure: worked ? m.strip.tenure(worked.years, worked.months) : null,
          pending: session.user.pending_org_assignment,
        }}
        avatarVersion={avatar.ok ? avatar.data.updated_at : null}
      />

      <div className="@container">
        <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_340px]">
          {row ? (
            <ContactCard
              initial={{ phone: row.phone, extension: row.extension }}
              email={row.email}
            />
          ) : (
            <Alert
              type="error"
              showIcon
              title={m.loadFailed}
              description={me.ok ? undefined : me.error.message}
            />
          )}

          <Panel className="@4xl:col-start-2 @4xl:row-span-2 @4xl:row-start-1">
            {lineState ? (
              <LineLinkSection
                status={lineState}
                result={query.line ?? null}
                companyName={companyName}
              />
            ) : (
              <Section
                id="profile-line"
                title={messages.notifications.line.titleFor(companyName)}
              >
                <Text type="danger">{line.ok ? "" : line.error.message}</Text>
              </Section>
            )}

            <Section id="profile-channels" title={m.channels.title}>
              {preferences.ok ? (
                <>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] text-[13px] [&>*]:border-t [&>*]:border-[var(--app-border-soft)] [&>*]:py-1.5 [&>*:nth-child(-n+2)]:border-t-0">
                    <span>{m.channels.inApp}</span>
                    <OnOff on label={m.channels.always} />
                    <span>{m.channels.email}</span>
                    <OnOff on={preferences.data.email} />
                    {preferences.data.teams_available && (
                      <>
                        <span>{m.channels.teams}</span>
                        <OnOff on={preferences.data.teams} />
                      </>
                    )}
                    <span>{m.channels.line}</span>
                    <OnOff
                      on={!!lineState?.linked?.is_friend}
                      label={
                        lineState?.linked
                          ? lineState.linked.is_friend
                            ? m.channels.on
                            : m.channels.lineNotFriend
                          : lineState?.configured
                            ? m.channels.lineNone
                            : m.channels.lineUnset
                      }
                    />
                    <span>{m.channels.digest}</span>
                    <span className="tabular-nums">
                      {`${String(preferences.data.digest_hour).padStart(2, "0")}:00`}
                    </span>
                  </div>
                  <Link href={ROUTES.notifications}>
                    <Button size="small" className="mt-3">
                      {m.channels.settings}
                    </Button>
                  </Link>
                </>
              ) : (
                <Text type="danger">{preferences.error.message}</Text>
              )}
            </Section>
          </Panel>

          <Panel>
            <Section id="profile-hr" title={m.hr.title}>
              {hr ? (
                <Ledger>
                  <LedgerRow label={mh.level}>
                    {hr.profile.level
                      ? `${hr.profile.level.code} ${hr.profile.level.name}`
                      : m.none}
                  </LedgerRow>
                  {hr.profile.employmentType !== undefined && (
                    <LedgerRow label={mh.employmentType}>
                      {mh.employmentTypes[hr.profile.employmentType] ??
                        hr.profile.employmentType}
                    </LedgerRow>
                  )}
                  <LedgerRow label={mh.status}>
                    <Tag
                      color={hr.profile.status === "active" ? "success" : undefined}
                    >
                      {mh.statuses[hr.profile.status] ?? hr.profile.status}
                    </Tag>
                  </LedgerRow>
                  <LedgerRow label={mh.skills}>
                    {hr.skills.length
                      ? hr.skills.map((skill) => (
                          <Tag
                            key={skill.skillId}
                            color={skill.certExpired ? "error" : "processing"}
                          >
                            {`${skill.name}, ${mh.proficiencies[skill.proficiency]}`}
                          </Tag>
                        ))
                      : m.none}
                  </LedgerRow>
                </Ledger>
              ) : (
                <p className="m-0 text-[13px] text-gray-600">{m.hr.empty}</p>
              )}
            </Section>

            <Section id="profile-account" title={m.account.title}>
              <Ledger>
                <LedgerRow label={m.account.username}>
                  {session.user.username}
                </LedgerRow>
                <LedgerRow label={m.account.companies}>
                  {session.companies
                    .filter((item) => item.via !== "system")
                    .map((item) => (
                      <Tag
                        key={item.id}
                        color={item.is_primary ? "processing" : undefined}
                      >
                        {item.is_primary
                          ? `${item.name}, ${m.account.primary}`
                          : item.name}
                      </Tag>
                    ))}
                </LedgerRow>
                <LedgerRow label={m.account.roles(companyName)}>
                  {session.roles.length
                    ? session.roles.map((role) => <Tag key={role}>{role}</Tag>)
                    : m.none}
                </LedgerRow>
                <LedgerRow label={m.account.lastLogin}>
                  <span className="tabular-nums">
                    {thaiDateTime(row?.lastLoginAt ?? null) ?? m.none}
                  </span>
                </LedgerRow>
              </Ledger>
            </Section>
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** One channel's state: green when it reaches the person, grey when it does not. */
function OnOff({ on, label }: { on: boolean; label?: string }) {
  return (
    <span
      className={
        on ? "font-medium text-[#236B41]" : "text-[var(--app-text-muted)]"
      }
    >
      {label ?? (on ? m.channels.on : m.channels.off)}
    </span>
  );
}
