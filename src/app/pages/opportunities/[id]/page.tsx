import { notFound, redirect } from "next/navigation";
import { OpportunityDetailView } from "@/components/crm/opportunities/opportunity-detail";
import { PastPricingExceptions } from "@/components/pricing/pricing-exceptions-table";
import {
  getOpportunity,
  getOpportunityActivities,
  getDealHandover,
  getNegotiations,
  getPhoneReservations,
  getLostReasons,
  getQuotations,
  getDealMargin,
  getOpportunitySalesAutomation,
} from "@/lib/api/sales";
import { SalesAutomationCard } from "@/components/crm/leads/sales-automation-card";
import { getRequests, getRequestTypes } from "@/lib/api/requests";
import {
  getDealPresalesRequests,
  getDealSolutions,
} from "@/lib/api/presales";
import { getCustomers } from "@/lib/api/customers";
import { getOrgUnitShapes } from "@/lib/api/org-units";
import { HOME_PATH } from "@/lib/routes";
import { can, canAny, getSession } from "@/lib/session";

/**
 * หน้ารายละเอียดโอกาสการขาย — ขั้น มูลค่า ปิดแพ้ / เปิดใบสั่งขาย (= ปิดชนะ และ
 * จุดที่ทะเบียนลูกค้าเกิด, PO 10 ก.ย. 2569) + คำเตือน KYC ระดับ product (CM-04
 * ชุดงาน B: เตือน ไม่ block). คำขอที่อ้างโอกาสการขายนี้ gate ก่อน fetch (C360-04
 * pattern); รายชื่อลูกค้าสำหรับกล่องเปิดใบสั่งขายก็เช่นกัน.
 */
export default async function OpportunityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** `?action=sale-order` — กระดานการ์ดส่งมาเมื่อลากไปคอลัมน์ "ชนะ". */
  searchParams: Promise<{ action?: string }>;
}) {
  const session = await getSession();
  if (!can(session, "crm.deal.read")) redirect(HOME_PATH);

  const { id } = await params;
  const { action } = await searchParams;
  const canReadRequests = can(session, "request.read");
  const canManage = can(session, "crm.deal.manage");

  const opportunityResult = await getOpportunity(id);
  // SCOPE-03: unseen answers 404 — render the same.
  if (!opportunityResult.ok) notFound();

  const needsCustomerPicker =
    canManage &&
    !opportunityResult.data.customer &&
    can(session, "crm.customer.read");

  const [
    reasonsResult,
    requestsResult,
    customersResult,
    quotationsResult,
    activitiesResult,
    typesResult,
    negotiationsResult,
    phoneResult,
    handoverResult,
    teamsResult,
    solutionsResult,
    presalesRequestsResult,
    marginResult,
    automationResult,
  ] = await Promise.all([
    getLostReasons(),
    canReadRequests
      ? getRequests({
          ref_type: "opportunity",
          ref_id: opportunityResult.data.opportunityCode,
          page_size: 50,
        })
      : Promise.resolve(null),
    needsCustomerPicker
      ? getCustomers({ page: 1, page_size: 100 })
      : Promise.resolve(null),
    // CD-76 — same `crm.sales.read` this page is already gated on.
    getQuotations({ opportunity_id: id, current: true, page_size: 50 }),
    // CD-65 — same `crm.sales.read`.
    getOpportunityActivities(id),
    // CD-81 / CD-130 — only to tell whether the viewer may raise the
    // contract or the solution type.
    (opportunityResult.data.contractRequestTypeCode ||
      opportunityResult.data.solutionRequestTypeCode ||
      opportunityResult.data.demoRequestTypeCode) &&
    canReadRequests
      ? getRequestTypes()
      : Promise.resolve(null),
    // CD-79 — same `crm.sales.read`.
    getNegotiations(id),
    // CD-78 — การ์ดเลขหมายที่จองมีสิทธิ์ของตัวเอง (22 ธ.ค. 2569); gate ก่อน fetch.
    can(session, "crm.phonenumber.read")
      ? getPhoneReservations(id)
      : Promise.resolve(null),
    // CD-84 — same `crm.sales.read`; only a won deal has one.
    opportunityResult.data.stage === "won"
      ? getDealHandover(id)
      : Promise.resolve(null),
    // CD-84 — the teams to hand over to, for whoever may send it
    // (`/org-units` answers `user.read` or `request.create`).
    canManage &&
    opportunityResult.data.stage === "won" &&
    canAny(session, ["user.read", "request.create"])
      ? getOrgUnitShapes()
      : Promise.resolve(null),
    // CD-132 — same `crm.sales.read`; only a deal that asks for solutions.
    opportunityResult.data.solutionRequestTypeCode
      ? getDealSolutions(id)
      : Promise.resolve(null),
    // CD-297 — same `crm.sales.read`; what each solution request is about.
    opportunityResult.data.solutionRequestTypeCode
      ? getDealPresalesRequests(id)
      : Promise.resolve(null),
    // CD-199 — same `crm.sales.read`; cost and margin masked by the API.
    getDealMargin(id),
    // why the sales workflow stopped — its own permission (23 ธ.ค. 2569); gate ก่อน fetch
    can(session, "crm.salesautomation.read")
      ? getOpportunitySalesAutomation(id)
      : Promise.resolve(null),
  ]);
  const contractCode = opportunityResult.data.contractRequestTypeCode ?? null;
  const contractTypeName =
    (typesResult?.ok &&
      typesResult.data.find((type) => type.code === contractCode)?.name) ||
    null;
  const solutionCode = opportunityResult.data.solutionRequestTypeCode ?? null;
  const solutionTypeName =
    (typesResult?.ok &&
      typesResult.data.find((type) => type.code === solutionCode)?.name) ||
    null;
  // CD-139 — likewise the Demo/POC type.
  const demoCode = opportunityResult.data.demoRequestTypeCode ?? null;
  const demoTypeName =
    (typesResult?.ok &&
      typesResult.data.find((type) => type.code === demoCode)?.name) ||
    null;

  return (
    <div className="flex flex-col gap-4">
      {/* why the sales workflow stopped (11 พ.ย. 2569) */}
      <SalesAutomationCard
        status={automationResult?.ok ? automationResult.data : null}
        target={{ kind: "opportunities", id: opportunityResult.data.id }}
        canStart={canManage}
      />
      {/* CD-205 — this customer's past pricing exceptions, on other deals. */}
      <PastPricingExceptions opportunityId={opportunityResult.data.id} />
      <OpportunityDetailView
        opportunity={opportunityResult.data}
        lostReasons={reasonsResult.ok ? reasonsResult.data : []}
        relatedRequests={
          requestsResult?.ok
            ? requestsResult.data.data
            : canReadRequests
              ? []
              : null
        }
        customers={customersResult?.ok ? customersResult.data.data : []}
        quotations={quotationsResult.ok ? quotationsResult.data.data : []}
        dealMargin={marginResult.ok ? marginResult.data : null}
        activities={activitiesResult.ok ? activitiesResult.data : []}
        canManage={canManage}
        contractTypeName={contractTypeName}
        solutionTypeName={solutionTypeName}
        demoTypeName={demoTypeName}
        solutions={solutionsResult?.ok ? solutionsResult.data : []}
        presalesRequests={
          presalesRequestsResult?.ok ? presalesRequestsResult.data : []
        }
        currentUserId={session?.user.id ?? null}
        negotiations={negotiationsResult.ok ? negotiationsResult.data : null}
        phoneNumbers={phoneResult?.ok ? phoneResult.data : null}
        handover={handoverResult?.ok ? handoverResult.data : null}
        handoverTeams={teamsResult?.ok ? teamsResult.data : []}
        openSaleOrderOnLoad={action === "sale-order"}
      />
    </div>
  );
}
