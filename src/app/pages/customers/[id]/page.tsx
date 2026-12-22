import { notFound, redirect } from "next/navigation";
import { CustomerDetailView } from "@/components/crm/customers/customer-detail";
import customers from "@/lib/api/customers";
import {
  getOpportunities,
  getQuotations,
  getSaleOrders,
} from "@/lib/api/sales";
import { HOME_PATH } from "@/lib/routes";
import { can, getSession } from "@/lib/session";
import { visibleCustomerTabs } from "@/lib/customer-tabs";

/**
 * หน้ารายละเอียดลูกค้า (CM-01) — ข้อมูลหลัก + แท็บผู้ติดต่อ / ที่อยู่ /
 * ประวัติการแก้ไข / ไทม์ไลน์. This page grows into มุมมองลูกค้า 360° (C360):
 * the future โอกาสการขาย/ใบเสนอราคา/เคส/การเงิน tabs mount here, each gated with
 * `can()` before any fetch (C360-04).
 */
export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!can(session, "crm.customer.read")) redirect(HOME_PATH);

  const { id } = await params;

  // แต่ละแท็บเห็นตามสิทธิ์ของแท็บนั้น (2 ธ.ค. 2569) — ปิดแท็บ = ไม่ fetch (C360-04)
  const tabs = visibleCustomerTabs(session?.permissions ?? []);
  // the requests, cases and contracts tabs are cut from one list
  const canReadRequests =
    tabs.has("requests") || tabs.has("cases") || tabs.has("contracts");
  const canReadDeals = tabs.has("opportunities");
  const canReadQuotations = tabs.has("quotations");
  const canReadOrders = tabs.has("saleOrders");

  const [
    detailResult,
    historyResult,
    timelineResult,
    optionsResult,
    summaryResult,
    consentsResult,
    requestsResult,
    opportunitiesResult,
    quotationsResult,
    saleOrdersResult,
  ] = await Promise.all([
    customers.getCustomer(id),
    tabs.has("history") ? customers.getCustomerHistory(id) : null,
    tabs.has("timeline") ? customers.getCustomerTimeline(id) : null,
    tabs.has("segments") ? customers.getSegmentOptions() : null,
    customers.getCustomerSummary(id),
    tabs.has("contacts") ? customers.getContactConsents(id) : null,
    // C360-04: gate-before-fetch — a viewer without request.read never
    // triggers this call, so no guaranteed-403 lands in the logs.
    canReadRequests && can(session, "request.read")
      ? // CD-68 — direct, and via the customer's deals and quotations
        customers.getCustomerRequests(id)
      : Promise.resolve(null),
    // C360-04: no read right → no call, tab hidden.
    canReadDeals
      ? getOpportunities({ customer_id: id, page_size: 50 })
      : Promise.resolve(null),
    // ฉบับที่ถูกเวอร์ชันใหม่แทนแล้วไม่นับ — ดูประวัติเวอร์ชันได้ในหน้าใบเสนอราคา
    canReadQuotations
      ? getQuotations({ customer_id: id, current: true, page_size: 50 })
      : Promise.resolve(null),
    canReadOrders
      ? getSaleOrders({ customer_id: id, page_size: 50 })
      : Promise.resolve(null),
  ]);

  // SCOPE-03: outside the caller's reach the backend answers 404 — render the
  // same, not an error page that admits the row exists.
  if (!detailResult.ok) notFound();

  // CD-62 — only a customer still waiting (or refused) has anything to show;
  // same `crm.customer.read` this page already requires.
  const approvalResult =
    detailResult.data.approvalStatus &&
    detailResult.data.approvalStatus !== "approved"
      ? await customers.getCustomerApproval(id)
      : null;

  return (
    <CustomerDetailView
      customer={detailResult.data}
      approval={
        approvalResult?.ok
          ? {
              ...approvalResult.data,
              // raising it makes a request as this viewer
              can_raise:
                approvalResult.data.can_raise && can(session, "request.create"),
            }
          : null
      }
      history={historyResult?.ok ? historyResult.data : []}
      timeline={timelineResult?.ok ? timelineResult.data : []}
      segmentOptions={optionsResult?.ok ? optionsResult.data : []}
      canManage={can(session, "crm.customer.manage")}
      canMerge={can(session, "admin.customer.merge")}
      canManageAssets={can(session, "service.asset.manage")}
      tabs={tabs}
      summary={summaryResult.ok ? summaryResult.data : null}
      consents={consentsResult?.ok ? consentsResult.data : []}
      relatedRequests={
        requestsResult?.ok
          ? requestsResult.data.rows
          : canReadRequests && can(session, "request.read")
            ? []
            : null
      }
      contractRequestTypeCode={
        requestsResult?.ok ? requestsResult.data.contractRequestTypeCode : null
      }
      customerOpportunities={
        opportunitiesResult?.ok
          ? opportunitiesResult.data.data
          : canReadDeals
            ? []
            : null
      }
      customerQuotations={
        quotationsResult?.ok
          ? quotationsResult.data.data
          : canReadQuotations
            ? []
            : null
      }
      customerSaleOrders={
        saleOrdersResult?.ok
          ? saleOrdersResult.data.data
          : canReadOrders
            ? []
            : null
      }
      canManageSales={can(session, "crm.deal.manage")}
    />
  );
}
