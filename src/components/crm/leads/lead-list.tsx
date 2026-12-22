"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Button,
  Checkbox,
  Input,
  Pagination,
  Segmented,
  Space,
  Table,
  Tag,
} from "antd";
import Text from "antd/es/typography/Text";
import {
  ConvertLeadModal,
  DisqualifyLeadModal,
  FindLeadModal,
  LeadFormModal,
  isLeadOpen,
  type LostStatus,
} from "@/components/crm/leads/lead-actions";
import { LeadBoard } from "@/components/crm/leads/lead-board";
import {
  leadSourceLabel,
  useLeadSources,
} from "@/components/crm/leads/lead-sources";
import { rememberLeadLayout, type LeadLayout } from "@/lib/lead-layout";
import { SearchSelect } from "@/components/ui/search-select";
import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import type { CustomerRow, LeadRow } from "@/lib/api/types";

const m = messages.sales.leads;

/**
 * Lead register — รับเข้า แก้ไข คัดออก (เหตุผลบังคับ ไม่มีการลบ) และแปลงเป็น
 * โอกาสการขายโดยข้อมูลไหลต่อ. The modals are shared with the detail page
 * (`lead-actions.tsx`) so both screens edit the same fields.
 */
export function LeadList({
  rows,
  total,
  page,
  pageSize,
  filters,
  layout,
  customers,
  canManage,
  canFindLeads,
  canSeeDeals,
}: {
  rows: LeadRow[];
  total: number;
  page: number;
  pageSize: number;
  filters: {
    search?: string;
    status?: string;
    mineOnly: boolean;
    /** CD-85 — Getter: leads with no customer yet. */
    newCustomer?: boolean;
  };
  layout: LeadLayout;
  customers: CustomerRow[];
  canManage: boolean;
  /** สั่ง AI หาบริษัท (`agent.find.manage`) — ไม่มีสิทธิ์ = ปุ่มหายไป */
  canFindLeads: boolean;
  /** `crm.sales.read` — see `LeadDetailView` */
  canSeeDeals: boolean;
}) {
  const router = useRouter();
  const sources = useLeadSources();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LeadRow | null>(null);
  const [disqualifying, setDisqualifying] = useState<LeadRow | null>(null);
  const [closeAs, setCloseAs] = useState<LostStatus>("disqualified");
  const [converting, setConverting] = useState<LeadRow | null>(null);
  const [finding, setFinding] = useState(false);

  /** ทุกอย่างที่หน้านี้อ่านจาก URL — ตัวกรอง มุมมอง และหน้าที่เปิดอยู่. */
  function navigate(
    next: Partial<typeof filters> & { layout?: LeadLayout; page?: number },
  ) {
    const merged = { ...filters, layout, ...next };
    const params = new URLSearchParams();
    if (merged.search) params.set("search", merged.search);
    if (merged.status) params.set("status", merged.status);
    if (merged.mineOnly) params.set("view", "mine");
    if (merged.newCustomer) params.set("new_customer", "true");
    if (merged.layout === "board") params.set("layout", "board");
    if (next.page && next.page > 1) params.set("page", String(next.page));
    router.push(`${ROUTES.leads}?${params.toString()}`);
  }

  function applyFilters(next: Partial<typeof filters>) {
    navigate(next);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input.Search
          className="max-w-xs"
          defaultValue={filters.search}
          placeholder={m.searchPlaceholder}
          allowClear
          onSearch={(value) => applyFilters({ search: value || undefined })}
        />
        <SearchSelect
          className="min-w-40"
          allowClear
          placeholder={m.filterStatus}
          value={filters.status}
          onChange={(value) =>
            applyFilters({ status: (value as string) || undefined })
          }
          options={Object.entries(m.status).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <Checkbox
          checked={filters.mineOnly}
          onChange={(event) => applyFilters({ mineOnly: event.target.checked })}
        >
          {m.mineOnly}
        </Checkbox>
        <Checkbox
          checked={filters.newCustomer}
          onChange={(event) =>
            applyFilters({ newCustomer: event.target.checked })
          }
        >
          {m.newCustomerOnly}
        </Checkbox>
        <div className="grow" />
        <Segmented<LeadLayout>
          value={layout}
          onChange={(value) => {
            rememberLeadLayout(value);
            navigate({ layout: value, page: 1 });
          }}
          options={[
            { value: "table", label: m.view.table },
            { value: "board", label: m.view.board },
          ]}
        />
        {canManage && (
          <Space>
            <Link href={ROUTES.leadImport}>
              <Button>{m.importer.openButton}</Button>
            </Link>
            {canFindLeads && (
              <Button onClick={() => setFinding(true)}>
                {m.findLead.openButton}
              </Button>
            )}
            <Button
              type="primary"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              {m.newLead}
            </Button>
          </Space>
        )}
      </div>

      {layout === "board" ? (
        <>
          <LeadBoard
            rows={rows}
            total={total}
            canManage={canManage}
            canSeeDeals={canSeeDeals}
            onEdit={(lead) => {
              setEditing(lead);
              setFormOpen(true);
            }}
            onConvert={(lead) => setConverting(lead)}
            onDisqualify={(lead, closeAs) => {
              setCloseAs(closeAs ?? "disqualified");
              setDisqualifying(lead);
            }}
            onMoved={() => router.refresh()}
          />
          {total > pageSize && (
            <Pagination
              className="text-right"
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger={false}
              onChange={(next) => navigate({ page: next })}
            />
          )}
        </>
      ) : (
        <Table<LeadRow>
          size="small"
          rowKey="id"
          dataSource={rows}
          locale={{ emptyText: m.empty }}
          pagination={{
            current: page,
            pageSize,
            total,
            hideOnSinglePage: true,
            onChange: (next) => navigate({ page: next }),
          }}
          columns={[
            {
              title: m.columns.name,
              dataIndex: "name",
              render: (name: string, row) => (
                <div>
                  <Link href={ROUTES.leadDetail(row.id)}>{name}</Link>
                  {row.leadCode && (
                    <Text type="secondary" className="block text-xs">
                      {row.leadCode}
                    </Text>
                  )}
                  {row.customer && (
                    <Link href={ROUTES.customerDetail(row.customer.id)}>
                      <Text type="secondary" className="block text-xs">
                        {row.customer.customerCode} · {row.customer.nameTh}
                      </Text>
                    </Link>
                  )}
                </div>
              ),
            },
            {
              title: m.columns.contact,
              dataIndex: "contactName",
              render: (contactName: string | null, row) =>
                [contactName, row.phone, row.mobile, row.email]
                  .filter(Boolean)
                  .join(" · ") || "—",
            },
            {
              // CD-85 — how far the approach has gone
              title: m.prospecting.title,
              key: "prospecting",
              width: 150,
              render: (_: unknown, row: LeadRow) => (
                <div className="text-xs">
                  <div>{m.attempts(row.contact_attempts ?? 0)}</div>
                  {row.last_contact_at && (
                    <Text type="secondary" className="block text-xs">
                      {m.lastContact(
                        new Date(row.last_contact_at).toLocaleDateString(
                          "th-TH",
                        ),
                      )}
                    </Text>
                  )}
                  <Tag
                    className="mt-0.5"
                    color={row.discovery_missing?.length ? "orange" : "green"}
                  >
                    {m.discoveryShort(4 - (row.discovery_missing?.length ?? 4))}
                  </Tag>
                </div>
              ),
            },
            {
              title: m.columns.source,
              dataIndex: "sourceCode",
              width: 140,
              render: (source: string | null, row) => (
                <span>
                  {source ? leadSourceLabel(sources, source) : "—"}
                  {row.campaign && (
                    <span className="block text-xs text-gray-500">
                      {row.campaign.code}
                    </span>
                  )}
                </span>
              ),
            },
            {
              title: m.columns.status,
              dataIndex: "status",
              width: 170,
              render: (status: LeadRow["status"], row) => (
                <Space size={4} orientation="vertical">
                  <Tag color={m.statusColor[status]}>
                    {m.status[status] ?? status}
                  </Tag>
                  {row.convertedOpportunity &&
                    (canSeeDeals ? (
                      <Link
                        href={ROUTES.opportunityDetail(
                          row.convertedOpportunity.id,
                        )}
                      >
                        <Text type="secondary" className="text-xs">
                          {row.convertedOpportunity.opportunityCode}
                        </Text>
                      </Link>
                    ) : (
                      <Text type="secondary" className="text-xs">
                        {row.convertedOpportunity.opportunityCode}
                      </Text>
                    ))}
                </Space>
              ),
            },
            ...(canManage
              ? [
                  {
                    title: "",
                    key: "actions",
                    width: 240,
                    render: (_: unknown, row: LeadRow) =>
                      isLeadOpen(row.status) ? (
                        <Space>
                          <Button
                            size="small"
                            onClick={() => {
                              setEditing(row);
                              setFormOpen(true);
                            }}
                          >
                            {m.actions.edit}
                          </Button>
                          {!row.convertedOpportunity && (
                            <Button
                              size="small"
                              type="primary"
                              onClick={() => setConverting(row)}
                            >
                              {m.actions.convert}
                            </Button>
                          )}
                          <Button
                            size="small"
                            danger
                            onClick={() => setDisqualifying(row)}
                          >
                            {m.actions.disqualify}
                          </Button>
                        </Space>
                      ) : null,
                  },
                ]
              : []),
          ]}
        />
      )}

      <LeadFormModal
        open={formOpen}
        lead={editing}
        onClose={() => setFormOpen(false)}
        onSaved={(id) => {
          setFormOpen(false);
          // Lead ใหม่ → เปิดหน้ารายละเอียดให้กรอกต่อ/ลงกิจกรรมได้เลย
          if (editing) router.refresh();
          else router.push(ROUTES.leadDetail(id));
        }}
      />
      <FindLeadModal
        open={finding}
        onClose={() => setFinding(false)}
        onStarted={(recordId) =>
          router.push(ROUTES.agentRecordDetail(recordId))
        }
      />
      <DisqualifyLeadModal
        key={`${disqualifying?.id ?? "closed"}-${closeAs}`}
        lead={disqualifying}
        initialStatus={closeAs}
        onClose={() => setDisqualifying(null)}
        onDone={() => {
          setDisqualifying(null);
          router.refresh();
        }}
      />
      <ConvertLeadModal
        key={converting?.id ?? "closed"}
        lead={converting}
        customers={customers}
        onClose={() => setConverting(null)}
        onDone={(opportunityId) => {
          setConverting(null);
          if (canSeeDeals) router.push(ROUTES.opportunityDetail(opportunityId));
          else router.refresh();
        }}
      />
    </div>
  );
}
