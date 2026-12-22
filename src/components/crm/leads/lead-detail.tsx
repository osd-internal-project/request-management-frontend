"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Collapse,
  DatePicker,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Space,
  Steps,
  Tabs,
  Tag,
  Tooltip,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import Text from "antd/es/typography/Text";
import Title from "antd/es/typography/Title";
import {
  AimOutlined,
  BankOutlined,
  CheckCircleFilled,
  CloseCircleOutlined,
  EditOutlined,
  FileTextOutlined,
  MailOutlined,
  MobileOutlined,
  PhoneOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { IntakeDataList } from "./intake-data-list";
import { LeadFieldsCard, type LeadField } from "./lead-fields-card";
import { LeadContactsCard } from "./lead-contacts-card";
import { LeadFilesCard } from "./lead-files-card";
import { LeadFocusCard } from "./lead-focus-card";
import { LeadProposalCard } from "./lead-proposal-card";
import { LeadQuoteItemsCard } from "./lead-quote-items-card";
import { leadSourceLabel, useLeadSources } from "./lead-sources";
import {
  ConvertLeadModal,
  DisqualifyLeadModal,
  LeadFormModal,
  LeadInfoModal,
  type LeadOwnerOption,
  isLeadLost,
  isLeadOpen,
} from "@/components/crm/leads/lead-actions";
import { formatAmount } from "@/components/crm/opportunities/opportunity-list";
import {
  ACTIVITY_ICON,
  ActivityList,
  ActivityModal,
  formatWhen,
  splitActivities,
} from "@/components/crm/activity-list";
import { appApi } from "@/lib/api/client";
import type { LeadFile } from "@/lib/api/sales";
import type { AgentRecordRow } from "@/lib/api/agent-records";

type AgentRight = { readonly read: boolean; readonly start: boolean };
/** งาน AI ที่การ์ดบน Lead ใช้ — `agent.<งาน>.read` / `.manage`. */
export type AgentRights = Readonly<
  Record<"research" | "products" | "proposal", AgentRight>
>;
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import type {
  CustomerRow,
  LeadActivityType,
  LeadDetail,
  LeadStatus,
  SalesActivity,
} from "@/lib/api/types";

const m = messages.sales.leads;
const md = m.detail;
const ma = md.activities;

/**
 * The pipeline as the page draws it. `converted` (Won) is the goal at the end;
 * `lost` / `disqualified` are not steps — they are the exits, shown as a banner.
 */
const PIPELINE: LeadStatus[] = [
  "new",
  "cannot_contact",
  "contacted",
  "qualified",
  "proposal",
  "negotiation",
  "converted",
];

/** ปุ่มลัดด้านขวา — สี่อย่างที่คนขายทำบ่อย; "บันทึก" อยู่ที่การ์ดผู้ติดต่อ. */
const QUICK_TYPES = ["call", "email", "meeting", "task"] as const;

function dash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

function initials(name: string): string {
  return name.trim().slice(0, 2).toUpperCase();
}

/**
 * หน้ารายละเอียด Lead — pipeline ด้านบน, ผู้ติดต่อซ้าย, ข้อมูล/กิจกรรมกลาง,
 * ปุ่มลัด + กิจกรรมค้างขวา. Every mutation calls the backend and then
 * `router.refresh()`; the server page re-reads, nothing is cached client-side.
 */
export function LeadDetailView({
  lead,
  files,
  running,
  customers,
  canManage,
  canSeeDeals,
  agentRights,
  canReadCustomers,
  people,
  me,
}: {
  lead: LeadDetail;
  /** ไฟล์บน Lead — proposal ที่อีเมลขอบคุณแนบไป */
  files: LeadFile[];
  /** งาน agent ของ Lead นี้ที่ยัง `processing` — newest first */
  running: AgentRecordRow[];
  customers: CustomerRow[];
  canManage: boolean;
  /** `crm.customer.read` — without it the customer picker stays read-only */
  canReadCustomers: boolean;
  /** owner picker; empty without `user.read` */
  people: LeadOwnerOption[];
  me: LeadOwnerOption;
  /** `crm.sales.read` — a lead-only seller keeps the deal's name but not a link to a page that redirects them home */
  canSeeDeals: boolean;
  /** สิทธิ์งาน AI ต่องาน — ไม่มี `read` = การ์ดหาย, ไม่มี `start` = ปุ่มสั่งหาย */
  agentRights: AgentRights;
}) {
  const router = useRouter();
  const sources = useLeadSources();
  const { message } = App.useApp();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);
  const [disqualifying, setDisqualifying] = useState(false);
  const [converting, setConverting] = useState(false);
  const [logging, setLogging] = useState<LeadActivityType | null>(null);
  const [discovering, setDiscovering] = useState(false);

  const open = isLeadOpen(lead.status);
  const editable = canManage && open;

  const { pending, done } = splitActivities(lead.activities);
  // `research` and `product_suggestions` are the agents', `selected_product` the sale's; the rest came with the lead
  const {
    research,
    product_suggestions: productSuggestions,
    selected_product: selectedProduct,
    // the bundle picked for this Lead — its own control on the quote-items card
    selected_bundle: selectedBundle,
    // the quotation's items, adjusted for this Lead — shown on their own card
    products: listedProducts,
    ...intake
  } = lead.intakeData ?? {};

  async function setStatus(status: LeadStatus) {
    if (status === lead.status) return;
    setError(null);
    setBusy(true);
    const result = await appApi(`leads/${lead.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    message.success(md.statusChanged);
    router.refresh();
  }

  async function toggleActivity(activity: SalesActivity, completed: boolean) {
    setError(null);
    const result = await appApi(`leads/${lead.id}/activities/${activity.id}`, {
      method: "PATCH",
      body: JSON.stringify({ completed }),
    });
    if (!result.ok) {
      setError(result.message);
      return;
    }
    message.success(ma.updated);
    router.refresh();
  }

  function onStep(index: number) {
    const target = PIPELINE[index];
    // Won is not a step someone takes: the customer's confirmation closes the Lead
    if (target === "converted") message.info(md.wonHint);
    else void setStatus(target);
  }

  const companyFields: LeadField[] = [
    { label: md.fields.name, value: lead.name },
    { label: md.fields.nameEn, value: lead.nameEn || null },
    { label: md.fields.taxId, value: lead.taxId || null },
    { label: md.fields.industry, value: lead.industry || null },
    { label: md.fields.companySize, value: lead.companySize || null },
    {
      label: md.fields.employeeCount,
      value:
        lead.employeeCount === null
          ? null
          : lead.employeeCount.toLocaleString("th-TH"),
    },
    { label: md.fields.productGroup, value: lead.productGroup || null },
    { label: md.fields.subProduct, value: lead.subProduct || null },
    {
      label: md.fields.projectRevenue,
      value:
        lead.projectRevenue === null
          ? null
          : `${formatAmount(lead.projectRevenue)} THB`,
    },
  ];
  const addressFields: LeadField[] = [
    { label: md.fields.addressLine, value: lead.addressLine || null },
    { label: md.fields.district, value: lead.district || null },
    { label: md.fields.province, value: lead.province || null },
    { label: md.fields.postalCode, value: lead.postalCode || null },
    { label: md.fields.country, value: lead.country || null },
  ];

  const currentStep = PIPELINE.indexOf(lead.status);
  const disqualified = isLeadLost(lead.status);

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert type="error" showIcon title={error} />}

      {lead.convertedOpportunity && !disqualified && (
        <Alert
          type={lead.status === "converted" ? "success" : "info"}
          showIcon
          title={
            lead.status === "converted"
              ? md.convertedBanner(lead.convertedOpportunity.opportunityCode)
              : md.dealOpenBanner(lead.convertedOpportunity.opportunityCode)
          }
          action={
            canSeeDeals ? (
              <Link
                href={ROUTES.opportunityDetail(lead.convertedOpportunity.id)}
              >
                <Button size="small" type="primary">
                  {md.openOpportunity}
                </Button>
              </Link>
            ) : undefined
          }
        />
      )}
      {disqualified && (
        <Alert
          type="warning"
          showIcon
          title={(lead.status === "lost"
            ? md.lostBanner
            : md.disqualifiedBanner)(lead.disqualifyReason ?? "")}
        />
      )}

      {/* หัว */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={ROUTES.leads}>← {md.backToList}</Link>
          <Title level={4} className="mb-1! mt-1!">
            {lead.name}
          </Title>
          <Space size={6} wrap>
            {lead.leadCode && (
              <Text type="secondary" className="text-xs">
                {lead.leadCode}
              </Text>
            )}
            <Tag color={m.statusColor[lead.status]}>
              {m.status[lead.status] ?? lead.status}
            </Tag>
            {lead.sourceCode && (
              <Tag variant="filled">
                {md.sourceLabel(leadSourceLabel(sources, lead.sourceCode))}
              </Tag>
            )}
            {lead.campaign && (
              <Link href={`${ROUTES.leads}?campaign_id=${lead.campaign.id}`}>
                <Tag color="purple">
                  {messages.campaigns.leadField}: {lead.campaign.name}
                </Tag>
              </Link>
            )}
            {lead.targetAccount && (
              <Link href={ROUTES.targetAccounts}>
                <Tag color="geekblue" icon={<AimOutlined />}>
                  {m.fromTarget} ·{" "}
                  {
                    messages.targetAccounts.priority[
                      lead.targetAccount.priority
                    ]
                  }
                </Tag>
              </Link>
            )}
            <Text type="secondary" className="text-xs">
              {md.createdAt(formatWhen(lead.createdAt))}
            </Text>
          </Space>
        </div>
        {editable && (
          <Space wrap>
            <Button icon={<EditOutlined />} onClick={() => setEditing(true)}>
              {md.edit}
            </Button>
            {!lead.convertedOpportunity && (
              <Button type="primary" onClick={() => setConverting(true)}>
                {m.actions.convert}
              </Button>
            )}
            <Button danger onClick={() => setDisqualifying(true)}>
              {m.actions.disqualify}
            </Button>
          </Space>
        )}
      </div>

      {/* Pipeline */}
      <Card size="small">
        <Steps
          size="small"
          type="dot"
          current={disqualified ? PIPELINE.length : currentStep}
          status={lead.status === "converted" ? "finish" : "process"}
          onChange={editable && !busy ? onStep : undefined}
          items={[
            ...PIPELINE.map((status, index) => ({
              title: (
                <Tooltip
                  title={
                    status === "converted" ? md.convertStep : m.status[status]
                  }
                >
                  <span
                    className={`whitespace-nowrap ${index === currentStep ? "font-semibold" : ""}`}
                  >
                    {md.pipelineShort[status] ?? m.status[status]}
                  </span>
                </Tooltip>
              ),
              disabled: !editable,
              // คัดออก = ออกจาก pipeline ไม่ใช่ผ่านทุกขั้น — ทุกขั้นค้างเป็น wait
              ...(disqualified
                ? { status: "wait" as const }
                : index < currentStep
                  ? { status: "finish" as const }
                  : {}),
            })),
            ...(disqualified
              ? [{ title: m.status[lead.status], status: "error" as const }]
              : []),
          ]}
        />
        {(editable || !open) && (
          <Text type="secondary" className="mt-2 block text-right text-xs">
            {editable ? md.pipelineHint : md.pipelineClosed}
          </Text>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[280px_minmax(0,1fr)_300px]">
        {/* ซ้าย — ผู้ติดต่อ + บริษัท/ที่อยู่ */}
        <div className="flex flex-col gap-4">
          <Card size="small">
            <div className="flex items-start gap-3">
              <Avatar size={40} className="shrink-0 bg-blue-600!">
                {initials(lead.contactName ?? lead.name)}
              </Avatar>
              <div className="min-w-0">
                <div className="font-medium">
                  {lead.contactName ?? lead.name}
                </div>
                {lead.contactPosition && (
                  <Text type="secondary" className="block text-xs">
                    {lead.contactPosition}
                  </Text>
                )}
                {lead.contactIsDecisionMaker && (
                  <Tag color="blue" variant="filled" className="mt-1 text-xs">
                    {md.contactCard.decisionMaker}
                  </Tag>
                )}
              </div>
            </div>
            <div className="mt-3 space-y-1 text-xs">
              <div className="flex items-start gap-2">
                <BankOutlined className="mt-0.5 text-gray-400" />
                <span>{lead.name}</span>
              </div>
              {lead.email && (
                <div className="flex items-start gap-2">
                  <MailOutlined className="mt-0.5 text-gray-400" />
                  <a href={`mailto:${lead.email}`} className="break-all">
                    {lead.email}
                  </a>
                </div>
              )}
              {lead.phone && (
                <div className="flex items-start gap-2">
                  <PhoneOutlined className="mt-0.5 text-gray-400" />
                  <a href={`tel:${lead.phone}`}>{lead.phone}</a>
                </div>
              )}
              {lead.mobile && (
                <div className="flex items-start gap-2">
                  <MobileOutlined className="mt-0.5 text-gray-400" />
                  <a href={`tel:${lead.mobile}`}>{lead.mobile}</a>
                </div>
              )}
            </div>
            {editable && (
              <Space className="mt-3" wrap>
                <Button
                  size="small"
                  icon={<FileTextOutlined />}
                  onClick={() => setLogging("note")}
                >
                  {md.contactCard.logActivity}
                </Button>
                <Tooltip title={lead.email ? undefined : md.noEmailHint}>
                  <Button
                    size="small"
                    icon={<MailOutlined />}
                    disabled={!lead.email}
                    href={lead.email ? `mailto:${lead.email}` : undefined}
                    onClick={() => setLogging("email")}
                  >
                    {md.contactCard.sendEmail}
                  </Button>
                </Tooltip>
              </Space>
            )}
          </Card>

          <LeadContactsCard
            leadId={lead.id}
            leadName={lead.name}
            contacts={lead.contacts ?? []}
            editable={editable}
          />

          <LeadFieldsCard
            title={md.sections.company}
            fields={companyFields}
            onEdit={editable ? () => setEditing(true) : null}
          />
          <LeadFieldsCard
            title={md.sections.address}
            fields={addressFields}
            onEdit={editable ? () => setEditing(true) : null}
          />
        </div>

        {/* กลาง — รายละเอียด / กิจกรรม */}
        <Tabs
          items={[
            {
              key: "details",
              label: md.tabs.details,
              children: (
                <div className="flex flex-col gap-4">
                  <DiscoveryCard
                    lead={lead}
                    editable={editable}
                    onEdit={() => setDiscovering(true)}
                  />
                  {agentRights.research.read && (
                    <LeadFocusCard
                      leadId={lead.id}
                      research={research}
                      suggestions={productSuggestions}
                      selected={selectedProduct}
                      running={running}
                      canStart={editable && agentRights.research.start}
                    />
                  )}
                  {(agentRights.products.read || agentRights.proposal.read) && (
                    <LeadProposalCard
                      leadId={lead.id}
                      suggestions={productSuggestions}
                      selected={selectedProduct}
                      latest={files.find((file) => file.kind === "proposal")}
                      running={running}
                      canSuggest={editable && agentRights.products.start}
                      canWrite={editable && agentRights.proposal.start}
                    />
                  )}
                  <LeadQuoteItemsCard
                    leadId={lead.id}
                    product={
                      (typeof selectedProduct === "string" &&
                        selectedProduct.trim()) ||
                      lead.subProduct?.trim() ||
                      null
                    }
                    bundleName={
                      (typeof selectedBundle === "string" &&
                        selectedBundle.trim()) ||
                      null
                    }
                    listed={listedProducts}
                    canEdit={editable}
                  />
                  <Card
                    size="small"
                    title={md.sections.lead}
                    extra={
                      editable ? (
                        <Button
                          type="link"
                          size="small"
                          icon={<EditOutlined />}
                          aria-label={md.infoEdit.title}
                          onClick={() => setEditingInfo(true)}
                        />
                      ) : null
                    }
                  >
                    <Descriptions size="small" column={{ xs: 1, md: 2 }}>
                      <Descriptions.Item label={md.fields.owner}>
                        {dash(lead.owner?.displayName)}
                      </Descriptions.Item>
                      <Descriptions.Item label={m.columns.source}>
                        {dash(
                          lead.sourceCode &&
                            leadSourceLabel(sources, lead.sourceCode),
                        )}
                      </Descriptions.Item>
                      {lead.sourceDetail && (
                        <Descriptions.Item label={md.fields.sourceDetail}>
                          {lead.sourceDetail}
                        </Descriptions.Item>
                      )}
                      <Descriptions.Item label={md.fields.customer}>
                        {lead.customer ? (
                          <Link href={ROUTES.customerDetail(lead.customer.id)}>
                            {lead.customer.customerCode} ·{" "}
                            {lead.customer.nameTh}
                            {lead.customer.branchName
                              ? ` · ${lead.customer.branchName}`
                              : ""}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </Descriptions.Item>
                      <Descriptions.Item label={md.fields.convertedTo}>
                        {lead.convertedOpportunity && canSeeDeals ? (
                          <Link
                            href={ROUTES.opportunityDetail(
                              lead.convertedOpportunity.id,
                            )}
                          >
                            {lead.convertedOpportunity.opportunityCode} ·{" "}
                            {lead.convertedOpportunity.title}
                          </Link>
                        ) : lead.convertedOpportunity ? (
                          `${lead.convertedOpportunity.opportunityCode} · ${lead.convertedOpportunity.title}`
                        ) : (
                          "—"
                        )}
                      </Descriptions.Item>
                      {lead.convertedAt && (
                        <Descriptions.Item label={md.fields.convertedAt}>
                          {formatWhen(lead.convertedAt)}
                        </Descriptions.Item>
                      )}
                      <Descriptions.Item
                        label={md.fields.updatedAt}
                        span="filled"
                      >
                        {formatWhen(lead.updatedAt)}
                      </Descriptions.Item>
                      {lead.disqualifyReason && (
                        <Descriptions.Item
                          label={md.fields.disqualifyReason}
                          span={2}
                        >
                          {lead.disqualifyReason}
                        </Descriptions.Item>
                      )}
                      <Descriptions.Item label={md.fields.note} span="filled">
                        <span className="whitespace-pre-wrap">
                          {dash(lead.note)}
                        </span>
                      </Descriptions.Item>
                    </Descriptions>
                    {Object.keys(intake).length > 0 && (
                      <div className="mt-3 border-t border-gray-100 pt-3">
                        <Text strong className="mb-1 block text-xs">
                          {md.sections.intake}
                        </Text>
                        <IntakeDataList data={intake} />
                      </div>
                    )}
                  </Card>
                </div>
              ),
            },
            {
              key: "activities",
              label: `${md.tabs.activities} · ${lead.activities.length}`,
              children: (
                <Card
                  size="small"
                  extra={
                    editable ? (
                      <Button
                        size="small"
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => setLogging("note")}
                      >
                        {ma.add}
                      </Button>
                    ) : null
                  }
                >
                  <ActivityList
                    activities={lead.activities}
                    editable={editable}
                    onToggle={toggleActivity}
                    emptyText={ma.empty}
                  />
                </Card>
              ),
            },
          ]}
        />

        {/* ขวา — ปุ่มลัด + กิจกรรมค้าง + ไฟล์ + Proposal */}
        <div className="flex flex-col gap-4">
          {editable && (
            <Card size="small">
              <div className="grid grid-cols-4 gap-2">
                {QUICK_TYPES.map((type) => (
                  <Button
                    key={type}
                    className="h-14! flex-col!"
                    icon={ACTIVITY_ICON[type]}
                    onClick={() => setLogging(type)}
                  >
                    <span className="text-xs">{md.quick[type]}</span>
                  </Button>
                ))}
              </div>
            </Card>
          )}

          <Card size="small" title={m.prospecting.title}>
            {lead.contact_attempts ? (
              <Descriptions size="small" column={1}>
                <Descriptions.Item label={m.prospecting.attempts}>
                  {lead.contact_attempts}
                </Descriptions.Item>
                <Descriptions.Item label={m.prospecting.lastContact}>
                  {lead.last_contact_at
                    ? formatWhen(lead.last_contact_at)
                    : "—"}
                </Descriptions.Item>
                <Descriptions.Item label={m.prospecting.lastOutcome}>
                  {lead.last_outcome ? (
                    <Tag color={ma.outcomeColor[lead.last_outcome]}>
                      {ma.outcome[lead.last_outcome]}
                    </Tag>
                  ) : (
                    "—"
                  )}
                </Descriptions.Item>
              </Descriptions>
            ) : (
              <Text type="secondary" className="text-xs">
                {m.prospecting.none}
              </Text>
            )}
          </Card>

          <Card
            size="small"
            title={ma.upcoming}
            styles={{ title: { whiteSpace: "normal" } }}
            extra={
              editable ? (
                <Button
                  type="link"
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => setLogging("task")}
                >
                  {ma.add}
                </Button>
              ) : null
            }
          >
            <ActivityList
              activities={pending}
              editable={editable}
              onToggle={toggleActivity}
              emptyText={ma.noUpcoming}
              compact
            />
            {done.length > 0 && (
              <Collapse
                ghost
                size="small"
                className="mt-2"
                items={[
                  {
                    key: "done",
                    label: `${ma.done} · ${done.length}`,
                    children: (
                      <ActivityList
                        activities={done.slice(0, 10)}
                        editable={editable}
                        onToggle={toggleActivity}
                        emptyText={ma.empty}
                        compact
                      />
                    ),
                  },
                ]}
              />
            )}
            {!open && (
              <Text type="secondary" className="mt-2 block text-xs">
                {ma.closedHint}
              </Text>
            )}
          </Card>

          <LeadFilesCard leadId={lead.id} files={files} canManage={canManage} />
        </div>
      </div>

      <LeadFormModal
        open={editing}
        lead={lead}
        onClose={() => setEditing(false)}
        onSaved={() => {
          setEditing(false);
          router.refresh();
        }}
      />
      {editingInfo && (
        <LeadInfoModal
          open
          lead={lead}
          customers={customers}
          canReadCustomers={canReadCustomers}
          people={people}
          me={me}
          onClose={() => setEditingInfo(false)}
          onSaved={() => {
            setEditingInfo(false);
            router.refresh();
          }}
        />
      )}
      <DisqualifyLeadModal
        lead={disqualifying ? lead : null}
        onClose={() => setDisqualifying(false)}
        onDone={() => {
          setDisqualifying(false);
          router.refresh();
        }}
      />
      <ConvertLeadModal
        key={converting ? `convert-${lead.id}` : "convert-closed"}
        lead={converting ? lead : null}
        customers={customers}
        onClose={() => setConverting(false)}
        onDone={(opportunityId) => {
          setConverting(false);
          if (canSeeDeals) router.push(ROUTES.opportunityDetail(opportunityId));
          else router.refresh();
        }}
      />
      <ActivityModal
        key={logging ? `log-${logging}` : "log-closed"}
        endpoint={`leads/${lead.id}/activities`}
        type={logging}
        withOutcome
        onClose={() => setLogging(null)}
        onSaved={() => {
          setLogging(null);
          router.refresh();
        }}
      />
      <DiscoveryModal
        lead={discovering ? lead : null}
        onClose={() => setDiscovering(false)}
        onSaved={() => {
          setDiscovering(false);
          router.refresh();
        }}
      />
    </div>
  );
}

const mdisc = m.discovery;

/**
 * CD-85 — what is known before a deal is opened. Warns when the company wants
 * it complete; the gate itself is the workflow's (PO 10 ก.ย. 2569).
 */
function DiscoveryCard({
  lead,
  editable,
  onEdit,
}: {
  lead: LeadDetail;
  editable: boolean;
  onEdit: () => void;
}) {
  const missing = new Set(lead.discovery_missing);
  const value = (item: string): string => {
    switch (item) {
      case "need":
        return dash(lead.discoveryNeed);
      case "budget":
        return (
          [
            lead.discoveryBudget === null
              ? null
              : `${formatAmount(lead.discoveryBudget)} THB`,
            lead.discoveryBudgetNote,
          ]
            .filter(Boolean)
            .join(" · ") || "—"
        );
      case "decision_maker":
        return dash(lead.discoveryDecisionMaker);
      default:
        return lead.discoveryTimeframe
          ? dayjs(lead.discoveryTimeframe).format("D MMM YYYY")
          : "—";
    }
  };

  return (
    <Card
      size="small"
      title={
        <Space size={6}>
          {mdisc.title}
          {missing.size === 0 ? (
            <Tag color="green">{mdisc.complete}</Tag>
          ) : (
            <Tag color="orange">{mdisc.missing(missing.size)}</Tag>
          )}
        </Space>
      }
      extra={
        editable ? (
          <Button size="small" icon={<EditOutlined />} onClick={onEdit}>
            {mdisc.edit}
          </Button>
        ) : null
      }
    >
      {lead.discovery_required &&
        missing.size > 0 &&
        isLeadOpen(lead.status) && (
          <Alert
            type="warning"
            showIcon
            className="mb-3"
            title={mdisc.requiredWarning}
          />
        )}
      <div className="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
        {(["need", "budget", "decision_maker", "timeframe"] as const).map(
          (item) => (
            <div key={item} className="min-w-0">
              <Space size={4} className="text-xs text-gray-500">
                {missing.has(item) ? (
                  <CloseCircleOutlined className="text-orange-500" />
                ) : (
                  <CheckCircleFilled className="text-green-600" />
                )}
                {mdisc.item[item]}
              </Space>
              <div className="whitespace-pre-wrap">{value(item)}</div>
            </div>
          ),
        )}
      </div>
    </Card>
  );
}

interface DiscoveryValues {
  discovery_need?: string;
  discovery_budget?: number | null;
  discovery_budget_note?: string;
  discovery_decision_maker?: string;
  discovery_timeframe?: Dayjs | null;
}

function DiscoveryModal({
  lead,
  onClose,
  onSaved,
}: {
  lead: LeadDetail | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<DiscoveryValues>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!lead) return;
    const values = form.getFieldsValue();
    setBusy(true);
    setError(null);
    const result = await appApi(`leads/${lead.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        discovery_need: values.discovery_need ?? "",
        discovery_budget: values.discovery_budget ?? null,
        discovery_budget_note: values.discovery_budget_note ?? "",
        discovery_decision_maker: values.discovery_decision_maker ?? "",
        discovery_timeframe: values.discovery_timeframe
          ? values.discovery_timeframe.format("YYYY-MM-DD")
          : null,
      }),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    message.success(mdisc.saved);
    onSaved();
  }

  return (
    <Modal
      open={lead !== null}
      title={mdisc.title}
      okText={mdisc.edit}
      confirmLoading={busy}
      onCancel={onClose}
      onOk={() => void submit()}
      mask={{ closable: false }}
      destroyOnHidden
    >
      {error && <Alert type="error" showIcon title={error} className="mb-3" />}
      {lead && (
        <Form<DiscoveryValues>
          form={form}
          layout="vertical"
          initialValues={{
            discovery_need: lead.discoveryNeed ?? "",
            discovery_budget:
              lead.discoveryBudget === null
                ? null
                : Number(lead.discoveryBudget),
            discovery_budget_note: lead.discoveryBudgetNote ?? "",
            discovery_decision_maker: lead.discoveryDecisionMaker ?? "",
            discovery_timeframe: lead.discoveryTimeframe
              ? dayjs(lead.discoveryTimeframe)
              : null,
          }}
        >
          <Form.Item name="discovery_need" label={mdisc.item.need}>
            <Input.TextArea rows={3} maxLength={4000} />
          </Form.Item>
          <div className="grid grid-cols-1 gap-x-3 md:grid-cols-2">
            <Form.Item name="discovery_budget" label={mdisc.budgetAmount}>
              <InputNumber<number> className="w-full" min={0} precision={2} />
            </Form.Item>
            <Form.Item name="discovery_budget_note" label={mdisc.budgetNote}>
              <Input maxLength={500} />
            </Form.Item>
            <Form.Item
              name="discovery_decision_maker"
              label={mdisc.item.decision_maker}
            >
              <Input maxLength={255} />
            </Form.Item>
            <Form.Item name="discovery_timeframe" label={mdisc.item.timeframe}>
              <DatePicker
                className="w-full"
                format="D MMM YYYY"
                placeholder={mdisc.timeframePlaceholder}
              />
            </Form.Item>
          </div>
        </Form>
      )}
    </Modal>
  );
}
