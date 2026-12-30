/** Landing route once a session exists; there is no `/` page. */
export const HOME_PATH = "/pages";

/**
 * PKCE leg 1 — the single entry point for signing in (AUTH-01).
 *
 * There is no login page in this application: everything that finds a request
 * unauthenticated sends the browser here, and this route sends it on to
 * Keycloak's own login form.
 */
export const AUTH_LOGIN_PATH = "/api/auth/login";

/**
 * The one page an unauthenticated browser is allowed to render.
 *
 * Reached only when the identity provider cannot be talked to at all — the
 * BFF's `fetch` to the backend threw. Redirecting again would repeat a call
 * that has no way of succeeding, so this page stops the bouncing and offers a
 * retry the user controls.
 */
export const RECONNECT_PATH = "/login/reconnect";

/**
 * Everything that used to live under `/login`.
 *
 * Only `RECONNECT_PATH` is a real page now; the rest of this prefix is old
 * links and bookmarks, which the proxy redirects rather than letting 404.
 */
export const LOGIN_PREFIX = "/login";

/**
 * CD-66 — customers' pages: the public request form and its status link.
 * They carry no session by design; the proxy leaves this prefix alone and the
 * pages reach the backend with a server-side API key (`lib/public`).
 */
export const PUBLIC_FORM_PREFIX = "/f";

/**
 * Clears the session cookies and ends the Keycloak session.
 *
 * Also the only safe destination when a session cannot be resolved — see the
 * comment in `app/pages/layout.tsx` about the redirect loop. The browser comes
 * out of it at Keycloak's login form, not at a page of ours.
 */
export const LOGOUT_PATH = "/api/auth/logout";

/**
 * Where a session that has run out sends the browser (AUTH-02).
 *
 * Always through logout: the cookies have to be cleared and the Keycloak SSO
 * session ended, or the user is signed straight back in without seeing why
 * they were thrown out.
 */
export const SESSION_EXPIRED_PATH = `${LOGOUT_PATH}?reason=session_expired`;

/** The account was switched off in this app (H2); Keycloak still signs it in. */
export const USER_SUSPENDED_REASON = "user_suspended";
export const SUSPENDED_LOGOUT_PATH = `${LOGOUT_PATH}?reason=${USER_SUSPENDED_REASON}`;

/** Keycloak signed the person in, but this app matched them to more than one user. */
export const IDENTITY_CONFLICT_REASON = "identity_conflict";
export const IDENTITY_CONFLICT_LOGOUT_PATH = `${LOGOUT_PATH}?reason=${IDENTITY_CONFLICT_REASON}`;

/** Keycloak signed the person in, but the backend failed while opening their account. */
export const ACCOUNT_ERROR_REASON = "account_error";
export const ACCOUNT_ERROR_LOGOUT_PATH = `${LOGOUT_PATH}?reason=${ACCOUNT_ERROR_REASON}`;

/** Reasons the logout route hands to the reconnect page instead of back to Keycloak. */
export const ACCOUNT_REASONS: readonly string[] = [
  USER_SUSPENDED_REASON,
  IDENTITY_CONFLICT_REASON,
  ACCOUNT_ERROR_REASON,
];

/**
 * The full CTD screen map (spec §16 mockups).
 *
 * S1 builds out the org and audit screens; the rest are routed placeholders so
 * the navigation, permissions, and URLs are settled before S2/S3 fill them in.
 */
export const ROUTES = {
  home: HOME_PATH,

  /** Screen 2 — งานค้างของฉัน */
  // Moved off the landing page (2026-11-14): `/pages` is now the main menu,
  // which every role can use; this queue needs `request.read`.
  myWork: `${HOME_PATH}/my-work`,
  /** Screen 3 — ยื่นคำขอใหม่ */
  newRequest: `${HOME_PATH}/requests/new`,
  /** Screen 4 — รายละเอียดคำขอ */
  requestDetail: (id: string) => `${HOME_PATH}/requests/${id}`,
  /**
   * งานทั้งหมด — the work of the groups the viewer heads.
   *
   * Still `/approvals` as a path: it replaced that screen rather than sitting
   * beside it, and moving the URL would break every link anyone had kept.
   */
  allWork: `${HOME_PATH}/approvals`,
  /** REQ-09 — รายงานคอขวด */
  bottleneckReport: `${HOME_PATH}/reports/bottleneck`,
  /** CD-50 — รายงานการทำตามกำหนด (SLA) */
  slaReport: `${HOME_PATH}/reports/sla-compliance`,
  /** APV-06 (CD-45) — ประวัติการใช้อำนาจอนุมัติ */
  decisionLog: `${HOME_PATH}/reports/approval-decisions`,
  /** CD-73 — แดชบอร์ด CRM */
  crmDashboard: `${HOME_PATH}/crm`,
  /** CD-71 — แคมเปญ */
  campaigns: `${HOME_PATH}/campaigns`,
  /** CD-271 */
  contentCalendar: `${HOME_PATH}/macom/content`,
  /** CD-273 */
  brandLibrary: `${HOME_PATH}/macom/brand`,
  /** CD-274 */
  campaignResults: `${HOME_PATH}/macom/results`,
  /** CD-289 — AI SMART */
  aiSmart: `${HOME_PATH}/smart`,
  targetAccounts: `${HOME_PATH}/target-accounts`,
  keeper: `${HOME_PATH}/keeper`,
  /** CD-75 — บันทึกการเข้าพบจากมือถือ */
  visitLog: `${HOME_PATH}/visit`,
  /** CD-84 งานส่งมอบ — กล่องของทีมที่รับ และที่ผู้ขายส่งไป; `?id=` เปิดใบนั้น. */
  handovers: `${HOME_PATH}/handovers`,
  /** CD-132 — ออกแบบ Solution; `?v=` เปิดเวอร์ชันนั้น. */
  solutionDetail: (id: string) => `${HOME_PATH}/solutions/${id}`,
  /** CD-82 — เป้าและพยากรณ์ */
  salesTargets: `${HOME_PATH}/sales-targets`,
  /** CD-83 — รายงานยอดขาย */
  salesReport: `${HOME_PATH}/reports/sales`,

  /** CRM ระยะ 1 — ทะเบียนลูกค้า (CM-01, spec artifact 856c08fd). */
  customers: `${HOME_PATH}/customers`,
  newCustomer: `${HOME_PATH}/customers/new`,
  customerImport: `${HOME_PATH}/customers/import`,
  leads: `${HOME_PATH}/leads`,
  leadImport: `${HOME_PATH}/leads/import`,
  /** แดชบอร์ดงานขายบน Lead — สี่หน้า สี่สิทธิ์ (`GET /lead-dashboards/*`). */
  leadExecutive: `${HOME_PATH}/leads/dashboard/executive`,
  leadSalesOverview: `${HOME_PATH}/leads/dashboard/sales-overview`,
  leadFollowUp: `${HOME_PATH}/leads/dashboard/follow-up`,
  leadWeeklySummary: `${HOME_PATH}/leads/dashboard/weekly-summary`,
  /** หน้ารายละเอียด Lead — pipeline, ข้อมูลบริษัท/ที่อยู่, กิจกรรม. */
  leadDetail: (id: string) => `${HOME_PATH}/leads/${id}`,
  /** งานที่ส่งให้ AI agent (Find Lead) — สถานะอัปเดตเองผ่าน SSE. */
  agentRecords: `${HOME_PATH}/agent-records`,
  agentRecordDetail: (id: string) => `${HOME_PATH}/agent-records/${id}`,
  opportunities: `${HOME_PATH}/opportunities`,
  opportunityDetail: (id: string) => `${HOME_PATH}/opportunities/${id}`,
  /** SUP-03 กล่องแจ้งเตือน */
  notifications: `${HOME_PATH}/notifications`,
  /** โปรไฟล์ของฉัน — ข้อมูลตัวเอง รูปโปรไฟล์ และ LINE; `/me/line` เดิม redirect มาที่นี่. */
  myProfile: `${HOME_PATH}/me`,
  /** D-Callcenter Workspace in its own window — outside the app shell. */
  phone: "/phone",
  /** CD-76 ใบเสนอราคา — ทะเบียน และหน้ารายละเอียดต่อเวอร์ชัน (แก้ร่างในหน้าเดียวกัน). */
  quotations: `${HOME_PATH}/quotations`,
  saleOrders: `${HOME_PATH}/sale-orders`,
  quotationDetail: (id: string) => `${HOME_PATH}/quotations/${id}`,
  /** ฉบับพิมพ์ A4 — นอก app shell, พิมพ์ / บันทึก PDF จากเบราว์เซอร์. */
  quotationPrint: (id: string) => `/print/quotations/${id}`,
  /** CD-194 — ราคาขายมาตรฐานต่อรหัสสินค้า. */
  pricingPrices: `${HOME_PATH}/pricing/prices`,
  /** CD-200 — markup rules. */
  pricingMarkup: `${HOME_PATH}/pricing/markup`,
  /** ชุดรายการของ product — item ที่ใบเสนอราคาของ product หนึ่งต้องมี. */
  pricingBundles: `${HOME_PATH}/pricing/bundles`,
  /** CD-205 — ทะเบียนข้อยกเว้นด้านราคา. */
  pricingExceptions: `${HOME_PATH}/pricing/exceptions`,
  /** CD-208 — วิเคราะห์ราคาและกำไร. */
  pricingAnalytics: `${HOME_PATH}/pricing/analytics`,
  /** CD-207 — อัตราต้นทุนบุคลากร (HR). */
  hrLaborRates: `${HOME_PATH}/hr/labor-rates`,
  /** CD-229 — ทะเบียนพนักงาน และโปรไฟล์ของฉัน. */
  hrEmployees: `${HOME_PATH}/hr/employees`,
  hrMe: `${HOME_PATH}/hr/me`,
  /** CD-230 — ลูกทีมของฉัน และรายชื่อทีมงานสำหรับจัดคน. */
  hrTeam: `${HOME_PATH}/hr/team`,
  hrStaff: `${HOME_PATH}/hr/staff`,
  /** CD-231 — Timesheet รายสัปดาห์ และหน้าอนุมัติของหัวหน้า. */
  hrTimesheet: `${HOME_PATH}/hr/timesheet`,
  hrTimesheetApprovals: `${HOME_PATH}/hr/timesheet/approvals`,
  /** CD-232 — การลา และความพร้อมของทีม. */
  hrLeave: `${HOME_PATH}/hr/leave`,
  hrLeaveApprovals: `${HOME_PATH}/hr/leave/approvals`,
  hrLeaveSettings: `${HOME_PATH}/hr/leave/settings`,
  hrAvailability: `${HOME_PATH}/hr/availability`,
  /** CD-233 — manday แผนเทียบจริง. */
  hrMandays: `${HOME_PATH}/hr/mandays`,
  /** CD-234 — ต้นทุนแรงงานงานบริการ. */
  hrLaborCosts: `${HOME_PATH}/hr/labor-costs`,
  /** CD-206 — ต้นทุนคู่ค้าจาก SAP. */
  pricingVendorCosts: `${HOME_PATH}/pricing/vendor-costs`,
  /** CD-142 — SAP's suppliers with the technical profile Pre-Sales keeps. */
  partners: `${HOME_PATH}/partners`,
  partnerDetail: (code: string) =>
    `${HOME_PATH}/partners/${encodeURIComponent(code)}`,
  /** CD-137 — technical proposal of an approved Solution version. */
  solutionProposalPrint: (id: string, versionNo: number) =>
    `/print/solutions/${id}/${versionNo}`,
  /** หน้ารายละเอียดลูกค้า — จะโตเป็นมุมมอง 360° (C360). */
  customerDetail: (id: string) => `${HOME_PATH}/customers/${id}`,
  customerEdit: (id: string) => `${HOME_PATH}/customers/${id}/edit`,
  /** CM-07/CM-02/CM-03 configuration — มิติกลุ่มลูกค้า, รูปแบบรหัส, threshold. */
  adminCrm: `${HOME_PATH}/admin/crm`,
  /** Product Group / Sub Product ของ Lead. */
  adminProductGroups: `${HOME_PATH}/admin/product-groups`,
  /** ขั้น (สถานะ) ของโอกาสการขาย. */
  adminOpportunityStatuses: `${HOME_PATH}/admin/opportunity-statuses`,
  callLogs: `${HOME_PATH}/call-logs`,
  callLogNew: `${HOME_PATH}/call-logs/new`,
  callLogDetail: (id: string) => `${HOME_PATH}/call-logs/${id}`,
  tickets: `${HOME_PATH}/tickets`,
  ticketNew: `${HOME_PATH}/tickets/new`,
  ticketDetail: (id: string) => `${HOME_PATH}/tickets/${id}`,
  /** ตัวเลือก เวลา และทีมของ Call log และ Ticket. */
  adminCoordination: `${HOME_PATH}/admin/coordination`,

  /** CD-92 — แดชบอร์ด Metabase ฝังผ่าน signed embed URL. */
  biDashboard: (key: string) => `${HOME_PATH}/bi/${key}`,
  /** CD-92 — ลิงก์เข้าหน้า setting ของ Metabase (แอดมิน BI). */
  adminBi: `${HOME_PATH}/admin/bi`,

  /** Screen A2 — ประเภทคำขอ, and Screen A1 — ตารางอำนาจอนุมัติ as its tabs. */
  adminRequestTypes: `${HOME_PATH}/admin/request-types`,
  /** SUP-01 — เวลาทำการและวันหยุด, what a business-hours SLA is measured against. */
  adminSla: `${HOME_PATH}/admin/sla`,
  /** Screen A3 — ผังทีมและสิทธิ์ */
  adminOrg: `${HOME_PATH}/admin/org`,
  adminAssignmentRules: `${HOME_PATH}/admin/assignment-rules`,
  /** Read-only Keycloak user directory. */
  adminUsers: `${HOME_PATH}/admin/users`,
  /** P5 ระดับระบบ — ผู้ใช้ทุกบริษัท, บริษัท, role กลาง/ระบบ. */
  systemUsers: `${HOME_PATH}/system/users`,
  systemCompanies: `${HOME_PATH}/system/companies`,
  systemRoles: `${HOME_PATH}/system/roles`,
  systemIntegrations: `${HOME_PATH}/system/integrations`,
  systemIntegrationDetail: (id: string) => `${HOME_PATH}/system/integrations/${id}`,
  systemCompanyDetail: (id: string) => `${HOME_PATH}/system/companies/${id}`,
  systemAudit: `${HOME_PATH}/system/audit`,
  /** SUP-04 — Audit log */
  adminAudit: `${HOME_PATH}/admin/audit`,
  /** บันทึกกระบวนการ End-to-End 7 ขั้น ที่ OSD Workflow เขียนเข้ามา. */
  adminProcessLogs: `${HOME_PATH}/admin/process-logs`,
  /** CD-55 — บันทึกการแจ้งเตือน */
  adminNotificationLog: `${HOME_PATH}/admin/notification-log`,
  /** CD-54 — ถ้อยคำการแจ้งเตือน */
  adminNotificationTemplates: `${HOME_PATH}/admin/notification-templates`,
  adminNotificationRules: `${HOME_PATH}/admin/notification-rules`,
  /** ระบบภายนอก: วิธีเรียก + กุญแจ + webhook + MCP + ประวัติการเรียก (22 ต.ค. 2569). */
  adminIntegrations: `${HOME_PATH}/admin/integrations`,
  adminIntegrationDetail: (id: string) => `${HOME_PATH}/admin/integrations/${id}`,
  /** เหตุการณ์ใน CTD → เริ่ม workflow บน OSD Workflow. */
  adminWorkflowTriggers: `${HOME_PATH}/admin/workflow-triggers`,
  /** งานขายอัตโนมัติ — mailbox + Microsoft Graph ต่อบริษัท. */
  adminMailSettings: `${HOME_PATH}/admin/mail-settings`,
  adminLineSettings: `${HOME_PATH}/admin/line-settings`,
  /** CD-275 */
  adminLlm: `${HOME_PATH}/admin/llm`,
  /** CD-279 */
  adminAiAudit: `${HOME_PATH}/admin/ai-audit`,
  /** The ผู้ช่วย AI panel's LibreChat host, per company. */
  adminChatWidget: `${HOME_PATH}/admin/chat-widget`,
  adminSoftphone: `${HOME_PATH}/admin/softphone`,
  /** เอกสารบริษัท — ระบบภายนอกดึงไปผ่าน External API. */
  adminDocuments: `${HOME_PATH}/admin/documents`,
  adminErpSync: `${HOME_PATH}/admin/erp-sync`,
  adminMigration: `${HOME_PATH}/admin/migration`,
  /** REQ-02 — รูปแบบเลขรันของทุกชนิดเอกสาร. */
  adminRunNumbers: `${HOME_PATH}/admin/run-numbers`,
  /** CD-18 PM — โครงการ. */
  projects: `${HOME_PATH}/projects`,
  /** CD-250 — the delivery team's board. */
  delivery: `${HOME_PATH}/delivery`,
  /** CD-255 — the service team's inbox of handovers. */
  deliveryHandovers: `${HOME_PATH}/delivery/handovers`,
  /** CD-256 — the delivery report. */
  deliveryReport: `${HOME_PATH}/delivery/report`,
  /** CD-259 — the knowledge base (CD-22 KBMS). */
  kb: `${HOME_PATH}/kb`,
  kbNew: `${HOME_PATH}/kb/new`,
  kbCategories: `${HOME_PATH}/kb/categories`,
  kbArticle: (id: string) => `${HOME_PATH}/kb/${id}`,
  kbEdit: (id: string) => `${HOME_PATH}/kb/${id}/edit`,
  /** CD-260 — reworking a published article, and what waits for review. */
  kbRevision: (id: string, revisionId: string) =>
    `${HOME_PATH}/kb/${id}/revisions/${revisionId}`,
  kbReview: `${HOME_PATH}/kb/review`,
  /** CD-262 — closed service jobs waiting to become knowledge. */
  kbField: `${HOME_PATH}/kb/field`,
  /** CD-265 — what AI channels searched and answered with. */
  kbAi: `${HOME_PATH}/kb/ai`,
  /** CD-266 — what the knowledge base can't answer yet. */
  kbGaps: `${HOME_PATH}/kb/gaps`,
  projectOpen: (contractId?: string) =>
    `${HOME_PATH}/projects/open${contractId ? `?contract=${contractId}` : ""}`,
  projectDetail: (id: string) => `${HOME_PATH}/projects/${id}`,
  /** CD-181 — one task, and the tasks handed to me. */
  projectTask: (projectId: string, taskId: string) =>
    `${HOME_PATH}/projects/${projectId}/tasks/${taskId}`,
  myTasks: `${HOME_PATH}/my-tasks`,
  /** CD-183 — risks the executives should see, across projects. */
  projectRisks: `${HOME_PATH}/projects/risks`,
  /** CD-217 — configuration values across the projects one may see. */
  projectConfigs: `${HOME_PATH}/projects/configs`,
  /** CD-180 — the team's load, week by week, across projects. */
  projectWorkload: `${HOME_PATH}/projects/workload`,
  /** CD-236 — what customers have installed. */
  serviceAssets: `${HOME_PATH}/service/assets`,
  serviceAssetImport: `${HOME_PATH}/service/assets/import`,
  /** CD-237 — warranties and service contracts. */
  serviceEntitlements: `${HOME_PATH}/service/entitlements`,
  /** CD-239 — service jobs. */
  serviceWorkOrders: `${HOME_PATH}/service/work-orders`,
  /** CD-241 — who answers out of hours. */
  serviceOnCall: `${HOME_PATH}/service/on-call`,
  /** CD-280 — AI CARE conversations. */
  careConversations: `${HOME_PATH}/service/care`,
  /** CD-242 — billed service jobs sent to SAP. */
  serviceBilling: `${HOME_PATH}/service/billing`,
  /** CD-243 — selling rates of service labour. */
  serviceLabourRates: `${HOME_PATH}/service/labour-rates`,
  /** CD-244 — PM rounds of every service contract. */
  servicePm: `${HOME_PATH}/service/pm`,
  /** CD-245 — claims to suppliers. */
  serviceClaims: `${HOME_PATH}/service/claims`,
  /** CD-246 — problems behind repeated faults. */
  serviceProblems: `${HOME_PATH}/service/problems`,
  /** CD-247 — service reports per cover and period. */
  serviceReports: `${HOME_PATH}/service/reports`,
  /** CD-248 — satisfaction after service jobs. */
  serviceSurveys: `${HOME_PATH}/service/surveys`,
  /** CD-249 — Customer Portal contacts. */
  servicePortal: `${HOME_PATH}/service/portal`,
  /** การเบิก — the work screen of FI05/FI06 tickets. */
  disbursements: `${HOME_PATH}/disbursements`,
  disbursementDetail: (docNo: string) =>
    `${HOME_PATH}/disbursements/${encodeURIComponent(docNo)}`,
  /** Cost Center master — the list forms pick from. */
  costCenters: `${HOME_PATH}/admin/cost-centers`,
  /** CD-192 — every running project, the most at risk first. */
  projectPortfolio: `${HOME_PATH}/projects/portfolio`,
  /** CD-161 — คลังสัญญา (ฝ่ายกฎหมาย). */
  contracts: `${HOME_PATH}/contracts`,
  contractDetail: (id: string) => `${HOME_PATH}/contracts/${id}`,
  /** CD-146 — แม่แบบสัญญา และร่างสัญญา (ฉบับล่าสุด หรือฉบับที่ระบุ). */
  contractTemplates: `${HOME_PATH}/contracts/templates`,
  /** CD-14 — ลงนามอิเล็กทรอนิกส์. */
  esignLayouts: `${HOME_PATH}/esign/layouts`,
  esignAuthorities: `${HOME_PATH}/esign/authorities`,
  esignMine: `${HOME_PATH}/esign`,
  esignSign: (signerId: string) => `${HOME_PATH}/esign/sign/${signerId}`,
  contractDraft: (id: string, version?: number, compare?: number) => {
    const query = new URLSearchParams();
    if (version) query.set("version", String(version));
    if (compare) query.set("compare", String(compare));
    const search = query.toString();
    return `${HOME_PATH}/contracts/drafts/${id}${search ? `?${search}` : ""}`;
  },
  /** CD-163 — ข้อผูกพันตามสัญญาที่ฉันรับผิดชอบ. */
  obligations: `${HOME_PATH}/obligations`,
  /** CD-66 — ช่องทางรับคำขอจากลูกค้า (web form / LINE / AI CARE). */
  adminIntakeChannels: `${HOME_PATH}/admin/intake-channels`,
  /** CD-66 — the public pages: no session, outside the proxy's gate. */
  publicForm: (slug: string) => `${PUBLIC_FORM_PREFIX}/${slug}`,
  publicStatus: (token: string) => `${PUBLIC_FORM_PREFIX}/status/${token}`,
} as const;
