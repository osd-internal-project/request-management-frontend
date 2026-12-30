import { messages } from "@/lib/messages";
import { ROUTES } from "@/lib/routes";
import type { Session } from "@/lib/session";
import { canSystem } from "@/lib/session-shape";

/** A string, not a component: menus are built on the server and cross to the client. */
export type MenuIconKey =
  | "inbox"
  | "salesMail"
  | "lineSettings"
  | "obligation"
  | "newRequest"
  | "allWork"
  | "bottleneck"
  | "slaReport"
  | "decisionLog"
  | "crmDashboard"
  | "customer"
  | "keeper"
  | "targetAccount"
  | "lead"
  | "leadExecutive"
  | "leadSalesOverview"
  | "leadFollowUp"
  | "leadWeeklySummary"
  | "agentRecord"
  | "visitLog"
  | "handover"
  | "opportunity"
  | "quotation"
  | "saleOrder"
  | "campaign"
  | "contentCalendar"
  | "brandLibrary"
  | "campaignResults"
  | "aiSmart"
  | "llm"
  | "aiAudit"
  | "chatWidget"
  | "softphone"
  | "companyDocuments"
  | "salesTarget"
  | "salesReport"
  | "contract"
  | "contractTemplate"
  | "requestType"
  | "intakeChannel"
  | "slaSettings"
  | "org"
  | "user"
  | "audit"
  | "notificationLog"
  | "notificationRule"
  | "notificationTemplate"
  | "biSettings"
  | "crmSettings"
  | "callLog"
  | "ticket"
  | "apiKey"
  | "erpSync"
  | "migration"
  | "runNumber"
  | "dashboard"
  | "myTask"
  | "esign"
  | "partner"
  | "project"
  | "pricingPrice"
  | "pricingMarkup"
  | "pricingBundle"
  | "pricingException"
  | "pricingAnalytics"
  | "hrLaborRate"
  | "hrEmployee"
  | "hrMe"
  | "hrTeam"
  | "hrStaff"
  | "delivery"
  | "deliveryHandover"
  | "deliveryReport"
  | "hrTimesheet"
  | "hrTimesheetApproval"
  | "hrLeave"
  | "hrLeaveApproval"
  | "hrLeaveSettings"
  | "hrAvailability"
  | "hrMandays"
  | "hrLaborCost"
  | "pricingVendorCost"
  | "projectPortfolio"
  | "projectRisk"
  | "projectConfig"
  | "projectWorkload"
  | "serviceAsset"
  | "serviceEntitlement"
  | "serviceWorkOrder"
  | "serviceOnCall"
  | "careConversations"
  | "serviceBilling"
  | "serviceLabourRate"
  | "servicePm"
  | "serviceClaim"
  | "serviceProblem"
  | "serviceReport"
  | "serviceSurvey"
  | "servicePortal"
  | "disbursementList"
  | "costCenters"
  | "esignLayout"
  | "esignAuthority"
  | "kb"
  | "kbCategory"
  | "kbReview"
  | "kbField"
  | "kbAi"
  | "kbGaps"
  | "workflowTrigger"
  | "assignmentRule"
  | "processLog"
  | "systemCompany"
  | "systemRole";

export interface MenuEntry {
  label: string;
  href: string;
  /** Optional: an entry without one shows the generic icon. */
  icon?: MenuIconKey;
  /** Shown only if the session holds at least one of these. */
  permissions?: readonly string[];
  /** P5: the same, against `system_permissions` — the ระบบ group only. */
  systemPermissions?: readonly string[];
  /** The module this entry belongs to, e.g. "ผู้ดูแลระบบ" — one icon in the rail. */
  group: string;
  /** Sub-heading inside the module's panel, for modules too long to scan flat. */
  section?: string;
}

/**
 * เมนูที่เคยเปิดทุกคนในโค้ด — admin ถอดได้บนหน้าบทบาท (2 ธ.ค. 2569). หน้าเดียวกันตรวจชุดเดียวกัน;
 * route backend ยัง `@Authenticated` (คุมแค่การเห็นเมนูและหน้า).
 */
export const MENU_GATES = {
  handover: ["crm.handover.read", "crm.deal.manage"],
  brand: ["crm.brand.read", "crm.campaign.manage"],
  hrSelf: ["hr.self.read"],
  hrTeam: ["hr.team.read", "hr.employee.manage"],
  projects: ["pm.workspace.read", "pm.project.read", "pm.project.manage"],
  kb: ["kb.article.read", "kb.article.manage"],
  disbursement: [
    "disbursement.list.read",
    "disbursement.read.any",
    "disbursement.verify",
    "disbursement.pay",
  ],
} as const satisfies Record<string, readonly string[]>;

/**
 * The navigation from the §16 mockups, each entry tagged with the permission
 * that reveals it.
 */
const MENU_ITEMS: readonly MenuEntry[] = [
  {
    label: messages.nav.myWork,
    href: ROUTES.myWork,
    icon: "inbox",
    permissions: ["request.read"],
    group: messages.nav.requestGroup,
  },
  /** CD-163 — obligations handed to me from contracts (anyone may hold one). */
  {
    label: messages.nav.obligations,
    href: ROUTES.obligations,
    icon: "obligation",
    permissions: ["notification.read"],
    group: messages.nav.requestGroup,
  },
  /** CD-181 — project tasks handed to me (anyone may be given one). */
  {
    label: messages.nav.myTasks,
    href: ROUTES.myTasks,
    icon: "myTask",
    permissions: ["notification.read"],
    group: messages.nav.requestGroup,
  },
  /** CD-14 — documents I am asked to sign (anyone may be a signer). */
  {
    label: messages.nav.esignMine,
    href: ROUTES.esignMine,
    icon: "esign",
    permissions: ["notification.read"],
    group: messages.nav.requestGroup,
  },
  {
    label: messages.nav.newRequest,
    href: ROUTES.newRequest,
    icon: "newRequest",
    permissions: ["request.create"],
    group: messages.nav.requestGroup,
  },
  /*
    Shown to everybody who can read requests, not only to heads: somebody who
    heads nothing sees the screen say so, which is a better answer than a menu
    item that appears the day they are made a head and is otherwise invisible.
  */
  {
    label: messages.nav.allWork,
    href: ROUTES.allWork,
    icon: "allWork",
    permissions: ["request.read"],
    group: messages.nav.requestGroup,
  },
  {
    label: messages.nav.bottleneckReport,
    href: ROUTES.bottleneckReport,
    icon: "bottleneck",
    permissions: ["report.request.read"],
    group: messages.nav.biGroup,
  },
  /** CD-50 — สัดส่วนงานตรงเวลา และคำขอค้างเกินกำหนด. */
  {
    label: messages.nav.slaReport,
    href: ROUTES.slaReport,
    icon: "slaReport",
    permissions: ["report.request.read"],
    group: messages.nav.biGroup,
  },
  /** APV-06 (CD-45) — ใครอนุมัติอะไร เมื่อไร ในฐานะอะไร + export. */
  {
    label: messages.nav.decisionLog,
    href: ROUTES.decisionLog,
    icon: "decisionLog",
    permissions: ["approval.history.read"],
    group: messages.nav.biGroup,
  },

  {
    label: messages.nav.callLogs,
    href: ROUTES.callLogs,
    icon: "callLog",
    permissions: ["calllog.read"],
    group: messages.nav.coordinationGroup,
  },
  {
    label: messages.nav.tickets,
    href: ROUTES.tickets,
    icon: "ticket",
    permissions: ["ticket.read"],
    group: messages.nav.coordinationGroup,
  },

  /** CD-73 — ภาพรวมลูกค้า Lead โอกาสการขาย กิจกรรม (ตามขอบเขตที่เห็น). */
  {
    label: messages.nav.crmDashboard,
    href: ROUTES.crmDashboard,
    icon: "crmDashboard",
    permissions: ["crm.target.read"],
    group: messages.nav.crmGroup,
  },
  /** CRM ระยะ 1 (CD-59) — หน้ารายละเอียดลูกค้าจะโตเป็นมุมมอง 360°. */
  {
    label: messages.nav.customers,
    href: ROUTES.customers,
    icon: "customer",
    permissions: ["crm.customer.read"],
    group: messages.nav.crmGroup,
  },
  /** CD-86 — Portfolio ลูกค้าเดิมของแกน Keeper: แผนบัญชี สุขภาพ รอบทบทวน. */
  {
    label: messages.nav.keeper,
    href: ROUTES.keeper,
    icon: "keeper",
    permissions: ["crm.keeper.read"],
    group: messages.nav.crmGroup,
  },
  /** CD-85 — บริษัทเป้าหมายของแกน Getter: เล็ง จัดลำดับ แล้วเริ่มเข้าหาเป็น Lead. */
  {
    label: messages.nav.targetAccounts,
    href: ROUTES.targetAccounts,
    icon: "targetAccount",
    permissions: ["crm.targetaccount.read"],
    group: messages.nav.crmGroup,
  },
  {
    label: messages.nav.leads,
    href: ROUTES.leads,
    icon: "lead",
    permissions: ["crm.lead.read"],
    group: messages.nav.crmGroup,
  },
  /** แดชบอร์ดงานขายบน Lead — หนึ่งสิทธิ์ต่อหนึ่งหน้า; แถวที่นับตามขอบเขต Lead ของผู้เปิด. */
  {
    label: messages.nav.leadExecutive,
    href: ROUTES.leadExecutive,
    icon: "leadExecutive",
    permissions: ["crm.salesexecutive.read"],
    group: messages.nav.crmGroup,
  },
  {
    label: messages.nav.leadSalesOverview,
    href: ROUTES.leadSalesOverview,
    icon: "leadSalesOverview",
    permissions: ["crm.salesoverview.read"],
    group: messages.nav.crmGroup,
  },
  {
    label: messages.nav.leadFollowUp,
    href: ROUTES.leadFollowUp,
    icon: "leadFollowUp",
    permissions: ["crm.followup.read"],
    group: messages.nav.crmGroup,
  },
  {
    label: messages.nav.leadWeeklySummary,
    href: ROUTES.leadWeeklySummary,
    icon: "leadWeeklySummary",
    permissions: ["crm.weeklysummary.read"],
    group: messages.nav.crmGroup,
  },
  /** งานของ AI agent — สิทธิ์ `read` ของทุก action ใน `AGENT_ACTIONS` (backend); มีอย่างใดก็เห็นเมนู. */
  {
    label: messages.nav.agentRecords,
    href: ROUTES.agentRecords,
    icon: "agentRecord",
    permissions: [
      "agent.find.read",
      "agent.research.read",
      "agent.products.read",
      "agent.proposal.read",
    ],
    group: messages.nav.crmGroup,
  },
  {
    label: messages.nav.visitLog,
    href: ROUTES.visitLog,
    icon: "visitLog",
    permissions: ["crm.visit.manage"],
    group: messages.nav.crmGroup,
  },
  /** CD-84 — ทีมที่รับงานไม่จำเป็นต้องมีสิทธิ์ CRM; หน้าเองแสดงเฉพาะงานของทีม. */
  {
    label: messages.nav.handovers,
    href: ROUTES.handovers,
    icon: "handover",
    permissions: MENU_GATES.handover,
    group: messages.nav.crmGroup,
  },
  {
    label: messages.nav.opportunities,
    href: ROUTES.opportunities,
    icon: "opportunity",
    permissions: ["crm.deal.read"],
    group: messages.nav.crmGroup,
  },
  /** CD-76 — ใบเสนอราคาทุกเวอร์ชัน; สร้างจากหน้ารายละเอียดโอกาสการขาย. */
  {
    label: messages.nav.quotations,
    href: ROUTES.quotations,
    icon: "quotation",
    permissions: ["crm.quotation.read"],
    group: messages.nav.crmGroup,
  },
  /** CD-88 — ใบสั่งขายทุกใบในขอบเขตที่เห็น พร้อมสถานะส่ง SAP; เปิดใบจากหน้าโอกาสการขาย. */
  {
    label: messages.nav.saleOrders,
    href: ROUTES.saleOrders,
    icon: "saleOrder",
    permissions: ["crm.order.read"],
    group: messages.nav.crmGroup,
  },
  /** CD-82 — เป้ารายเดือนเทียบยอดจริงและพยากรณ์. */
  {
    label: messages.nav.salesTargets,
    href: ROUTES.salesTargets,
    icon: "salesTarget",
    permissions: ["crm.target.read"],
    group: messages.nav.crmGroup,
  },
  /** CD-83 — ยอดขาย อัตราการปิด เหตุผลที่แพ้ ผลงานรายบุคคล (ตามขอบเขตที่เห็น). */
  {
    label: messages.nav.salesReport,
    href: ROUTES.salesReport,
    icon: "salesReport",
    permissions: ["crm.target.read"],
    group: messages.nav.crmGroup,
  },

  /** CD-142 — คู่ค้า: ผู้ขายจาก SAP + ข้อมูลทางเทคนิคที่ Pre-Sales เก็บ. */
  {
    label: messages.nav.partners,
    href: ROUTES.partners,
    icon: "partner",
    permissions: ["presales.solution.read", "presales.solution.manage"],
    group: messages.nav.presalesGroup,
  },

  /** CD-175 — โครงการ: ทั้งบริษัท (pm.project.read) หรือที่ฉันอยู่ในทีม. */
  {
    label: messages.nav.projects,
    href: ROUTES.projects,
    icon: "project",
    permissions: MENU_GATES.projects,
    group: messages.nav.pmGroup,
  },

  /** CD-194 — ราคาขายมาตรฐาน: Pricing เป็นเจ้าของราคาอ้างอิงแหล่งเดียว. */
  {
    label: messages.nav.pricingPrices,
    href: ROUTES.pricingPrices,
    icon: "pricingPrice",
    permissions: ["pricing.price.read", "pricing.price.manage"],
    group: messages.nav.pricingGroup,
  } /** CD-200 — markup by work type, SAP item group and customer group. */,
  {
    label: messages.nav.pricingMarkup,
    href: ROUTES.pricingMarkup,
    icon: "pricingMarkup",
    permissions: ["pricing.price.read", "pricing.price.manage"],
    group: messages.nav.pricingGroup,
  },
  /** ชุดรายการของ product (12 พ.ย. 2569) — which SAP items a product's quotation carries. */
  {
    label: messages.nav.pricingBundles,
    href: ROUTES.pricingBundles,
    icon: "pricingBundle",
    permissions: ["pricing.price.read", "pricing.price.manage"],
    group: messages.nav.pricingGroup,
  },
  /** CD-250 — the delivery team's board across projects. */
  {
    label: messages.nav.delivery,
    href: ROUTES.delivery,
    icon: "delivery",
    permissions: ["delivery.read", "delivery.manage", "pm.project.read"],
    group: messages.nav.deliveryGroup,
  },
  /** CD-256 — phases, on-time acceptance and installments past due. */
  {
    label: messages.nav.deliveryReport,
    href: ROUTES.deliveryReport,
    icon: "deliveryReport",
    permissions: [
      "delivery.read",
      "delivery.manage",
      "delivery.receivable.read",
      "pm.project.read",
      "crm.sales.read",
    ],
    group: messages.nav.deliveryGroup,
  },
  /** CD-255 — what the delivery team handed the service team. */
  {
    label: messages.nav.deliveryHandovers,
    href: ROUTES.deliveryHandovers,
    icon: "deliveryHandover",
    permissions: [
      "service.asset.read",
      "service.asset.manage",
      "delivery.read",
      "delivery.manage",
    ],
    group: messages.nav.deliveryGroup,
  },
  /** CD-229 — the employee register (HR's facts on top of the directory). */
  {
    label: messages.nav.hrEmployees,
    href: ROUTES.hrEmployees,
    icon: "hrEmployee",
    permissions: ["hr.employee.read", "hr.employee.manage"],
    group: messages.nav.hrGroup,
  },
  /** CD-229 — everyone's own profile. */
  {
    label: messages.nav.hrMe,
    href: ROUTES.hrMe,
    icon: "hrMe",
    permissions: MENU_GATES.hrSelf,
    group: messages.nav.hrGroup,
  },
  /** CD-230 — the people below me (supervisors). */
  {
    label: messages.nav.hrTeam,
    href: ROUTES.hrTeam,
    icon: "hrTeam",
    permissions: MENU_GATES.hrTeam,
    group: messages.nav.hrGroup,
  },
  /** CD-231 — everyone logs their week. */
  {
    label: messages.nav.hrTimesheet,
    href: ROUTES.hrTimesheet,
    icon: "hrTimesheet",
    permissions: MENU_GATES.hrSelf,
    group: messages.nav.hrGroup,
  },
  /** CD-231 — supervisors (and HR) approve or return submitted weeks. */
  {
    label: messages.nav.hrTimesheetApprovals,
    href: ROUTES.hrTimesheetApprovals,
    icon: "hrTimesheetApproval",
    permissions: MENU_GATES.hrTeam,
    group: messages.nav.hrGroup,
  },
  /** CD-232 — everyone asks for leave and sees what is left. */
  {
    label: messages.nav.hrLeave,
    href: ROUTES.hrLeave,
    icon: "hrLeave",
    permissions: MENU_GATES.hrSelf,
    group: messages.nav.hrGroup,
  },
  /** CD-232 — supervisors (and HR) decide on leave. */
  {
    label: messages.nav.hrLeaveApprovals,
    href: ROUTES.hrLeaveApprovals,
    icon: "hrLeaveApproval",
    permissions: MENU_GATES.hrTeam,
    group: messages.nav.hrGroup,
  },
  /** CD-232 — who is free when (the backend decides whom one sees). */
  {
    label: messages.nav.hrAvailability,
    href: ROUTES.hrAvailability,
    icon: "hrAvailability",
    permissions: MENU_GATES.hrTeam,
    group: messages.nav.hrGroup,
  },
  /** CD-233 — manday plan against actual (PM, Pricing, HR). */
  {
    label: messages.nav.hrMandays,
    href: ROUTES.hrMandays,
    icon: "hrMandays",
    permissions: [
      "pm.project.read",
      "pm.project.manage",
      "pricing.price.read",
      "pricing.price.manage",
      "hr.employee.read",
      "hr.employee.manage",
    ],
    group: messages.nav.hrGroup,
  },
  /** CD-234 — service labour cost (pay-derived). */
  {
    label: messages.nav.hrLaborCosts,
    href: ROUTES.hrLaborCosts,
    icon: "hrLaborCost",
    permissions: ["hr.rate.read"],
    group: messages.nav.hrGroup,
  },
  /** CD-232 — kinds of leave and allowances (HR). */
  {
    label: messages.nav.hrLeaveSettings,
    href: ROUTES.hrLeaveSettings,
    icon: "hrLeaveSettings",
    permissions: ["hr.employee.read", "hr.employee.manage"],
    group: messages.nav.hrGroup,
  },
  /** CD-230 — who is here, at what level, with which skills (staffing). */
  {
    label: messages.nav.hrStaff,
    href: ROUTES.hrStaff,
    icon: "hrStaff",
    permissions: [
      "hr.employee.read",
      "hr.employee.manage",
      "pm.project.manage",
      "presales.solution.manage",
    ],
    group: messages.nav.hrGroup,
  },
  /** CD-207 — people's cost per manday by level × work type (HR). */
  {
    label: messages.nav.hrLaborRates,
    href: ROUTES.hrLaborRates,
    icon: "hrLaborRate",
    permissions: ["hr.rate.read", "hr.rate.manage"],
    group: messages.nav.hrGroup,
  },
  /** CD-208 — margin and discount by customer, work type, salesperson, vendor. */
  {
    label: messages.nav.pricingAnalytics,
    href: ROUTES.pricingAnalytics,
    icon: "pricingAnalytics",
    permissions: ["pricing.price.read"],
    group: messages.nav.pricingGroup,
  },
  /** CD-205 — every case outside the pricing policy, with reason and approver. */
  {
    label: messages.nav.pricingExceptions,
    href: ROUTES.pricingExceptions,
    icon: "pricingException",
    permissions: ["pricing.price.read"],
    group: messages.nav.pricingGroup,
  },
  /** CD-206 — suppliers' costs from SAP, with their date. */
  {
    label: messages.nav.pricingVendorCosts,
    href: ROUTES.pricingVendorCosts,
    icon: "pricingVendorCost",
    permissions: ["pricing.price.read"],
    group: messages.nav.pricingGroup,
  },

  /** CD-192 — ภาพรวมโครงการ เรียงโครงการที่เสี่ยงเกินเกณฑ์ขึ้นก่อน. */
  {
    label: messages.nav.projectPortfolio,
    href: ROUTES.projectPortfolio,
    icon: "projectPortfolio",
    permissions: ["pm.project.read"],
    group: messages.nav.pmGroup,
  },

  /** CD-183 — ความเสี่ยงที่ผู้บริหารต้องเห็น ข้ามทุกโครงการ. */
  {
    label: messages.nav.projectRisks,
    href: ROUTES.projectRisks,
    icon: "projectRisk",
    permissions: ["pm.project.read"],
    group: messages.nav.pmGroup,
  },

  /** CD-236 — ทะเบียนอุปกรณ์ที่ติดตั้งของลูกค้า. */
  {
    label: messages.nav.serviceAssets,
    href: ROUTES.serviceAssets,
    icon: "serviceAsset",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-239 — ใบสั่งงานบริการ (เคส + อยู่ในสัญญา/เก็บเงิน). */
  {
    label: messages.nav.serviceWorkOrders,
    href: ROUTES.serviceWorkOrders,
    icon: "serviceWorkOrder",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-280 — บทสนทนา AI CARE กับลูกค้าทุกช่องทาง. */
  {
    label: messages.nav.careConversations,
    href: ROUTES.careConversations,
    icon: "careConversations",
    permissions: ["service.care.manage"],
    group: messages.nav.serviceGroup,
  },

  /** CD-241 — ตารางเวรนอกเวลา. */
  {
    label: messages.nav.serviceOnCall,
    href: ROUTES.serviceOnCall,
    icon: "serviceOnCall",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-242 — ใบเรียกเก็บงานบริการที่ส่ง SAP. */
  {
    label: messages.nav.serviceBilling,
    href: ROUTES.serviceBilling,
    icon: "serviceBilling",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-243 — อัตราค่าแรงเรียกเก็บงานบริการ. */
  {
    label: messages.nav.serviceLabourRates,
    href: ROUTES.serviceLabourRates,
    icon: "serviceLabourRate",
    permissions: ["service.asset.manage"],
    group: messages.nav.serviceGroup,
  },

  /** CD-244 — รอบบำรุงรักษาตามแผนของสัญญาบริการ. */
  {
    label: messages.nav.servicePm,
    href: ROUTES.servicePm,
    icon: "servicePm",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-245 — เคลมเครื่อง/อะไหล่เสียคืนคู่ค้า. */
  {
    label: messages.nav.serviceClaims,
    href: ROUTES.serviceClaims,
    icon: "serviceClaim",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-246 — ปัญหาที่เกิดซ้ำ. */
  {
    label: messages.nav.serviceProblems,
    href: ROUTES.serviceProblems,
    icon: "serviceProblem",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-247 — รายงานผลการให้บริการต่อสัญญาและงวด. */
  {
    label: messages.nav.serviceReports,
    href: ROUTES.serviceReports,
    icon: "serviceReport",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-248 — ความพึงพอใจหลังปิดงานบริการ. */
  {
    label: messages.nav.serviceSurveys,
    href: ROUTES.serviceSurveys,
    icon: "serviceSurvey",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-249 — เชิญผู้ติดต่อลูกค้าเข้า Customer Portal. */
  {
    label: messages.nav.servicePortal,
    href: ROUTES.servicePortal,
    icon: "servicePortal",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** การเบิก — asked and approved as a request (FI05/FI06); the money work has its own list. */
  {
    label: messages.nav.disbursementList,
    href: ROUTES.disbursements,
    icon: "disbursementList",
    permissions: MENU_GATES.disbursement,
    group: messages.nav.financeGroup,
  },
  {
    label: messages.nav.costCenters,
    href: ROUTES.costCenters,
    icon: "costCenters",
    permissions: ["admin.cost-center.manage"],
    group: messages.nav.financeGroup,
  },

  /** CD-237 — ประกันและสัญญาบริการที่คุ้มครองอุปกรณ์. */
  {
    label: messages.nav.serviceEntitlements,
    href: ROUTES.serviceEntitlements,
    icon: "serviceEntitlement",
    permissions: ["service.asset.read"],
    group: messages.nav.serviceGroup,
  },

  /** CD-259 — the knowledge base: every member of staff searches and writes drafts. */
  {
    label: messages.nav.kb,
    href: ROUTES.kb,
    icon: "kb",
    permissions: MENU_GATES.kb,
    group: messages.nav.kbGroup,
  },
  /** CD-260 — drafts waiting for review, and articles due for review. */
  {
    label: messages.nav.kbReview,
    href: ROUTES.kbReview,
    icon: "kbReview",
    permissions: MENU_GATES.kb,
    group: messages.nav.kbGroup,
  },
  /** CD-262 — closed service jobs waiting to become knowledge. */
  {
    label: messages.nav.kbField,
    href: ROUTES.kbField,
    icon: "kbField",
    permissions: [
      "kb.article.manage",
      "service.asset.manage",
      "presales.solution.manage",
    ],
    group: messages.nav.kbGroup,
  },
  /** CD-265 — what AI channels searched and answered with. */
  {
    label: messages.nav.kbAi,
    href: ROUTES.kbAi,
    icon: "kbAi",
    permissions: ["kb.article.manage"],
    group: messages.nav.kbGroup,
  },
  /** CD-266 — knowledge gaps; whoever is handed one fills it from here. */
  {
    label: messages.nav.kbGaps,
    href: ROUTES.kbGaps,
    icon: "kbGaps",
    permissions: MENU_GATES.kb,
    group: messages.nav.kbGroup,
  },
  /** CD-259 — process categories, kept by the knowledge owners. */
  {
    label: messages.nav.kbCategories,
    href: ROUTES.kbCategories,
    icon: "kbCategory",
    permissions: ["kb.article.manage"],
    group: messages.nav.kbGroup,
  },
  /** CD-71/CD-268 — แคมเปญ งบ และผลถึงยอดขาย (ทีม MACOM). */
  {
    label: messages.nav.campaigns,
    href: ROUTES.campaigns,
    icon: "campaign",
    permissions: ["crm.sales.read"],
    group: messages.nav.macomGroup,
  },
  /** CD-271 — ปฏิทินคอนเทนต์ทุกช่องทาง. */
  {
    label: messages.nav.contentCalendar,
    href: ROUTES.contentCalendar,
    icon: "contentCalendar",
    permissions: ["crm.sales.read", "crm.campaign.manage"],
    group: messages.nav.macomGroup,
  },
  /** CD-273 — โลโก้ เทมเพลต เอกสารนำเสนอฉบับปัจจุบัน — ทุกคนหยิบใช้ได้. */
  {
    label: messages.nav.brandLibrary,
    href: ROUTES.brandLibrary,
    icon: "brandLibrary",
    permissions: MENU_GATES.brand,
    group: messages.nav.macomGroup,
  },
  /** CD-274 — ผลแคมเปญถึงรายได้จริง (Data Mart). */
  {
    label: messages.nav.campaignResults,
    href: ROUTES.campaignResults,
    icon: "campaignResults",
    permissions: ["crm.campaign.manage", "report.dashboard.read"],
    group: messages.nav.macomGroup,
  },
  /** CD-289 — AI SMART: แหล่งกวาด Lead และรายชื่อที่กวาดได้ก่อนเข้า CRM. */
  {
    label: messages.nav.aiSmart,
    href: ROUTES.aiSmart,
    icon: "aiSmart",
    // CD-295 — executives see the results without the prospect list
    permissions: ["smart.prospect.read", "report.dashboard.read"],
    group: messages.nav.macomGroup,
  },

  /** CD-180 — ภาระงานทีมรายสัปดาห์ข้ามโครงการ (ผู้จัดคน / หัวหน้าทีม). */
  {
    label: messages.nav.projectWorkload,
    href: ROUTES.projectWorkload,
    icon: "projectWorkload",
    permissions: MENU_GATES.projects,
    group: messages.nav.pmGroup,
  },

  /** CD-217 — ค้นหาค่าตั้งค่าข้ามโครงการที่ผู้ใช้เห็น (ไม่ค้นในค่าลับ). */
  {
    label: messages.nav.projectConfigs,
    href: ROUTES.projectConfigs,
    icon: "projectConfig",
    permissions: MENU_GATES.projects,
    group: messages.nav.pmGroup,
  },

  /** CD-161 — คลังสัญญา: สัญญาทุกฉบับของบริษัท (ลูกค้า NDA MSA คู่สัญญาอื่น). */
  {
    label: messages.nav.contracts,
    href: ROUTES.contracts,
    icon: "contract",
    permissions: ["legal.contract.read"],
    group: messages.nav.legalGroup,
  },
  /** CD-165 — แม่แบบช่องลงนาม: ใครลงนาม หน้าใด ตำแหน่งใด ลำดับใด. */
  {
    label: messages.nav.esignLayouts,
    href: ROUTES.esignLayouts,
    icon: "esignLayout",
    permissions: ["esign.manage"],
    group: messages.nav.legalGroup,
  },
  /** CD-172 — who may sign for the company, up to what amount. */
  {
    label: messages.nav.esignAuthorities,
    href: ROUTES.esignAuthorities,
    icon: "esignAuthority",
    permissions: ["esign.manage"],
    group: messages.nav.legalGroup,
  },
  /** CD-146 — แม่แบบสัญญา: ข้อสัญญาพร้อมตัวแปรที่เติมจากดีลตอนเริ่มร่าง. */
  {
    label: messages.nav.contractTemplates,
    href: ROUTES.contractTemplates,
    icon: "contractTemplate",
    permissions: ["legal.contract.read"],
    group: messages.nav.legalGroup,
  },
  {
    // ตารางอำนาจอนุมัติ (A1) has no entry of its own: it is two tabs of the
    // request type it belongs to, reached from ประเภทคำขอ below.
    label: messages.nav.adminRequestTypes,
    href: ROUTES.adminRequestTypes,
    icon: "requestType",
    permissions: ["admin.request-type.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  /** CD-66 — ลูกค้ายื่นคำขอเองผ่านแบบฟอร์มสาธารณะ / LINE / AI CARE. */
  {
    label: messages.nav.adminIntakeChannels,
    href: ROUTES.adminIntakeChannels,
    icon: "intakeChannel",
    permissions: ["admin.request-type.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  {
    label: messages.nav.adminSla,
    href: ROUTES.adminSla,
    icon: "slaSettings",
    permissions: ["admin.sla.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  {
    label: messages.nav.adminOrg,
    href: ROUTES.adminOrg,
    icon: "org",
    permissions: ["admin.org.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionAccess,
  },
  /** ตารางทีม — OSD Workflow จัดคนรับงานของแต่ละบทบาทจากตารางนี้. */
  {
    label: messages.nav.adminAssignmentRules,
    href: ROUTES.adminAssignmentRules,
    icon: "assignmentRule",
    permissions: ["admin.org.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionAccess,
  },
  {
    label: messages.nav.adminUsers,
    href: ROUTES.adminUsers,
    icon: "user",
    permissions: ["user.read"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionAccess,
  },
  {
    label: messages.nav.adminAudit,
    href: ROUTES.adminAudit,
    icon: "audit",
    permissions: ["audit.read"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionAudit,
  },
  /** กระบวนการ 7 ขั้น — ทุก step ที่ OSD Workflow บันทึกเข้ามา. */
  {
    label: messages.nav.adminProcessLogs,
    href: ROUTES.adminProcessLogs,
    icon: "processLog",
    permissions: ["audit.read"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionAudit,
  },
  /** CD-55 — ส่งถึงใคร เมื่อไร ช่องทางใด อ่านแล้วหรือยัง. */
  {
    label: messages.nav.adminNotificationLog,
    href: ROUTES.adminNotificationLog,
    icon: "notificationLog",
    permissions: ["audit.read"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionNotifications,
  },
  /** CD-53 — กติกาแจ้งเตือนจากเหตุการณ์ (สัญญา/ใบแจ้งหนี้/KYC/ดีลเงียบ) รวมที่เดียว. */
  {
    label: messages.nav.adminNotificationRules,
    href: ROUTES.adminNotificationRules,
    icon: "notificationRule",
    permissions: ["admin.notification.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionNotifications,
  },
  /** CD-54 — ถ้อยคำการแจ้งเตือนต่อเหตุการณ์ ของแต่ละบริษัท. */
  {
    label: messages.nav.adminNotificationTemplates,
    href: ROUTES.adminNotificationTemplates,
    icon: "notificationTemplate",
    permissions: ["admin.notification.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionNotifications,
  },
  {
    label: messages.nav.adminBi,
    href: ROUTES.adminBi,
    icon: "biSettings",
    permissions: ["admin.bi.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  {
    label: messages.nav.adminCrm,
    href: ROUTES.adminCrm,
    icon: "crmSettings",
    permissions: ["admin.crm.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  {
    label: messages.nav.adminProductGroups,
    href: ROUTES.adminProductGroups,
    icon: "crmSettings",
    permissions: ["admin.crm.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  {
    label: messages.nav.adminOpportunityStatuses,
    href: ROUTES.adminOpportunityStatuses,
    icon: "crmSettings",
    permissions: ["admin.crm.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  {
    label: messages.nav.adminCoordination,
    href: ROUTES.adminCoordination,
    icon: "crmSettings",
    permissions: ["admin.coordination.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  /** กุญแจ API + webhook + MCP ของแต่ละระบบภายนอก (หน้าเดิมสองหน้า redirect มาที่นี่). */
  {
    label: messages.nav.adminIntegrations,
    href: ROUTES.adminIntegrations,
    icon: "apiKey",
    permissions: ["admin.integration.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  {
    label: messages.nav.adminWorkflowTriggers,
    href: ROUTES.adminWorkflowTriggers,
    icon: "workflowTrigger",
    permissions: ["admin.integration.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  {
    label: messages.nav.adminMailSettings,
    href: ROUTES.adminMailSettings,
    icon: "salesMail",
    permissions: ["admin.integration.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  {
    label: messages.nav.adminLineSettings,
    href: ROUTES.adminLineSettings,
    icon: "lineSettings",
    permissions: ["admin.integration.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** CD-275 — LLM Gateway: โมเดลต่องาน AI โควตา ราคา และการใช้งาน. */
  {
    label: messages.nav.adminLlm,
    href: ROUTES.adminLlm,
    icon: "llm",
    permissions: ["admin.llm.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** CD-279 — บันทึก AI: การเรียก MCP tool และโมเดล ค้นย้อนหลัง + อายุการเก็บ. */
  {
    label: messages.nav.adminAiAudit,
    href: ROUTES.adminAiAudit,
    icon: "aiAudit",
    permissions: ["admin.ai.audit"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** แผงผู้ช่วย AI โหลด LibreChat จากที่อยู่ไหน (http / https) ต่อบริษัท. */
  {
    label: messages.nav.adminChatWidget,
    href: ROUTES.adminChatWidget,
    icon: "chatWidget",
    permissions: ["admin.chat-widget.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** เลขต่อ SIP ของ softphone ต่อผู้ใช้ — รหัสเก็บแบบเข้ารหัส ไม่แสดงบนจอ. */
  {
    label: messages.nav.adminSoftphone,
    href: ROUTES.adminSoftphone,
    icon: "softphone",
    permissions: ["admin.softphone.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** เอกสารบริษัท — มีวันที่ออกเอกสาร / ทั่วไป ให้ระบบภายนอกดึงผ่าน External API. */
  {
    label: messages.nav.adminDocuments,
    href: ROUTES.adminDocuments,
    icon: "companyDocuments",
    permissions: ["admin.document.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** CM-06 / CD-88 — งานส่ง SAP ที่ไม่สำเร็จ ดูข้อผิดพลาดแล้วกดส่งใหม่. */
  {
    label: messages.nav.adminErpSync,
    href: ROUTES.adminErpSync,
    icon: "erpSync",
    permissions: ["admin.integration.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  /** หน้า migrate ข้อมูลเดิม (14 ธ.ค. 2569) — ทางเดียวของการย้ายข้อมูลจากระบบเดิม. */
  {
    label: messages.nav.adminMigration,
    href: ROUTES.adminMigration,
    icon: "migration",
    permissions: ["admin.migration.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionIntegrations,
  },
  {
    label: messages.nav.adminRunNumbers,
    href: ROUTES.adminRunNumbers,
    icon: "runNumber",
    permissions: ["admin.run-number.manage"],
    group: messages.nav.adminGroup,
    section: messages.nav.adminSectionModules,
  },
  /** P5 ระดับระบบ — เห็นเฉพาะคนที่ถือ `system.*` (role ระบบ ไม่ใช่ role บริษัท). */
  {
    label: messages.nav.systemUsers,
    href: ROUTES.systemUsers,
    icon: "user",
    systemPermissions: ["system.user.read"],
    group: messages.nav.systemGroup,
  },
  {
    label: messages.nav.systemCompanies,
    href: ROUTES.systemCompanies,
    icon: "systemCompany",
    systemPermissions: ["system.company.manage"],
    group: messages.nav.systemGroup,
  },
  {
    label: messages.nav.systemRoles,
    href: ROUTES.systemRoles,
    icon: "systemRole",
    systemPermissions: ["system.role.manage"],
    group: messages.nav.systemGroup,
  },
  {
    label: messages.nav.systemIntegrations,
    href: ROUTES.systemIntegrations,
    icon: "apiKey",
    systemPermissions: ["system.integration.manage"],
    group: messages.nav.systemGroup,
  },
  {
    label: messages.nav.systemAudit,
    href: ROUTES.systemAudit,
    icon: "audit",
    systemPermissions: ["system.audit.read"],
    group: messages.nav.systemGroup,
  },
];

/** The rail icon for each module, keyed by `MenuEntry.group`. */
export const GROUP_ICONS: Readonly<Record<string, MenuIconKey>> = {
  [messages.nav.requestGroup]: "inbox",
  [messages.nav.biGroup]: "dashboard",
  [messages.nav.coordinationGroup]: "callLog",
  [messages.nav.crmGroup]: "customer",
  [messages.nav.macomGroup]: "campaign",
  [messages.nav.presalesGroup]: "opportunity",
  [messages.nav.pricingGroup]: "pricingPrice",
  [messages.nav.pmGroup]: "project",
  [messages.nav.deliveryGroup]: "delivery",
  [messages.nav.serviceGroup]: "serviceWorkOrder",
  [messages.nav.hrGroup]: "hrEmployee",
  [messages.nav.financeGroup]: "disbursementList",
  [messages.nav.legalGroup]: "contract",
  [messages.nav.kbGroup]: "kb",
  [messages.nav.adminGroup]: "org",
  [messages.nav.systemGroup]: "systemRole",
};

/** One BI dashboard as the menu needs it — `key` and `title` from `GET /bi/menu`. */
export interface BiMenuDashboard {
  key: string;
  title: string;
}

/** Every gated CRM entry — P3 "เห็นเมนู CRM" marks each seen or not. */
export const crmMenuEntries = (): MenuEntry[] =>
  MENU_ITEMS.filter(
    (item) =>
      item.group === messages.nav.crmGroup && Boolean(item.permissions?.length),
  );

/** Gated entries a permission set opens — the role screen's "what they will see" panel. */
export const menuEntriesFor = (permissions: readonly string[]): MenuEntry[] =>
  MENU_ITEMS.filter(
    (item) =>
      !item.systemPermissions?.length &&
      (item.permissions ?? []).some((permission) =>
        permissions.includes(permission),
      ),
  );

/**
 * The menu this session may see (ROLE-06).
 *
 * Filtering here is for usability only — a user who types an admin URL still
 * gets a 403 from the backend, because `PolicyGuard` re-checks the same
 * permission on every call. Never treat a hidden menu item as access control.
 *
 * CD-92 v2: the BI entries are no longer fixed — the layout passes in whatever
 * `GET /bi/menu` answered for this caller (already filtered per team by the
 * backend), and they render under the BI group between reports and admin.
 *
 * Passing no session yields an empty menu rather than the full one, so a
 * failed `/auth/me` degrades closed.
 */
export const accessMenuItems = (
  session?: Session | null,
  biDashboards: readonly BiMenuDashboard[] = [],
): MenuEntry[] => {
  if (!session) return [];

  const biEntries: MenuEntry[] = biDashboards.map((dashboard) => ({
    label: dashboard.title,
    href: ROUTES.biDashboard(dashboard.key),
    icon: "dashboard",
    permissions: ["report.dashboard.read"],
    group: messages.nav.biGroup,
  }));

  const adminStart = MENU_ITEMS.findIndex(
    (item) => item.group === messages.nav.adminGroup,
  );
  const items =
    adminStart === -1
      ? [...MENU_ITEMS, ...biEntries]
      : [
          ...MENU_ITEMS.slice(0, adminStart),
          ...biEntries,
          ...MENU_ITEMS.slice(adminStart),
        ];

  return items.filter((item) =>
    item.systemPermissions?.length
      ? item.systemPermissions.some((permission) =>
          canSystem(session, permission),
        )
      : !item.permissions?.length ||
        item.permissions.some((permission) =>
          session.permissions.includes(permission),
        ),
  );
};
