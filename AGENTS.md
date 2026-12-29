<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!--
  Everything below sits outside the managed block above. `next dev` upserts only
  the text between its markers (`upsertAgentRulesBlock` keeps what comes before
  and after), so these rules survive a regeneration.
-->

# request-management frontend — working rules

The block above is not decoration. Five screens were written without opening
`node_modules/next/dist/docs/`, and the cost was real: antd `Table` columns carry
`render` functions, a function cannot cross the server→client boundary, and the
page 500s at serialisation with the data already fetched. Read the App Router
guide before touching a screen. `src/components/reports/bottleneck-table.tsx` is
the worked example of the fix — a `"use client"` component the server page
renders.

**A client component takes only `import type` from `src/lib/api/<domain>`.** Those modules
call `apiGet`, which reads `next/headers`; one value import (`disbursementFileUrl`) failed
`yarn build`. Put client-side helpers beside the component (`components/disbursement/format.ts`).

## Where a component goes

`src/components/` is grouped by who uses it, not by what the file is called:
`layout/`, `requests/`, `crm/{customers,leads,opportunities,quotations}/`,
`admin/` (with `admin/org/` for the six parts of `/pages/admin/org`),
`notifications/`, `reports/`. `ui/` is only for components used across groups —
`search-select.tsx` earns its place there with 22 importers; a "generic-sounding"
name does not.

## Working to the plan

**The plan lives under `~/.claude/plans/`.** It is authoritative; memory of it is not.

There is deliberately **no progress file**. What a screen actually covers is established by
running `yarn spec:check` in the backend repo: it compares every §16 screen against
`docs/screen-checklist.json` and writes `docs/spec-coverage.md`. It reads this repo's
sources directly, so a screen that is half-built shows as `8/16`, not as done.

The rules for working a plan and reporting a checklist are in `~/.claude/AGENTS.md`; the
incidents that produced them are recorded once, in
[`../request-management-backend/AGENTS.md`](../request-management-backend/AGENTS.md).
Neither is repeated here.

## Resolving conflicts and verifying a change

The rules are in
[`../request-management-backend/AGENTS.md`](../request-management-backend/AGENTS.md#resolving-conflicts-and-verifying-a-change)
and apply here unchanged: never take one side of a conflict whole, read
`git show --remerge-diff HEAD` before committing a merge, and keep the diff to
the task. The frontend check before calling a change done is
`npx tsc --noEmit` plus `yarn build` — unless the user chose to skip the build; that choice stands through the deploy, so never re-run it on my own (14 Dec 2026, build started on "deploy" after the user had said skip, disk 2.3 GB → 627 MB) — and every page that calls an endpoint
you changed, not only the page you were asked about.

## Branch names

`<type>/<topic>` in lowercase English words joined by `-`; a ticket number goes last (`-cd298`). Use the same name in both repos for the same work.

| Type | For | Lifetime |
|---|---|---|
| `main` | the main line | permanent |
| `deploy/<env>` | what a server runs: `deploy/labs`, `deploy/uat`, `deploy/prod`, `deploy/cloudpond` | permanent, never deleted |
| `feat/` `fix/` `refactor/` `chore/` `docs/` `ci/` | one piece of work | deleted on GitHub once merged into `main` |
| `ai-team/` | created by the AI Team tooling, never by hand | that tooling's |
| `archive/` | kept to look at, never worked on | kept |

No other prefix (`ready/`, `backup/`, `uat/`, `task/`, `resolve/`, `version/`). A merge staged before a push happens on the target branch itself, not on a side branch left behind. On 28 Dec 2026 the env branches had three spellings (`deploy-osd-uat`, `deploys/labs`, `uat/iam-login`) and 55 merged branches sat on GitHub.

## Screens

Screens are specified in §16 of
[`../request-management-backend/docs/ctd-foundation-spec.md`](../request-management-backend/docs/ctd-foundation-spec.md).
There are exactly 8 mockups (หน้าที่ 1–5, A1, A2, A3) — there is no A4. Compare
line by line against §16 before calling a screen finished; where no mockup exists,
match §16's house style rather than inventing a new one.

All user-facing text lives in `src/lib/messages.ts`. No Thai string literals in
components.

UI work: invoke both `pstack:poteto-mode` and `frontend-design` on every new user message that touches UI (user corrected this repeatedly, 30 Oct 2026).
Invoking is not using: before proposing a layout, read the whole screen file and its sibling detail pages, and turn the frontend-design output into plan items — the lead-detail "re-layout" shrank to one card title through per-item questions (31 Oct 2026).

An approved mock is the spec, not the existing screen: open the mock file, list every region of the picked view (what shows, where, what a click does), and build that — even when it means replacing the old component. The 3-tab org page kept the old `OrgAdmin` layout and bolted a drawer onto it for the smallest diff, so the approved inline 3-column profile and unit panel never existed (1 Dec 2026).

A redesign that drops a tab or section answers, per item, "removed or moved — to where — why" before asking anything; the permission-screen redesign asked "where should visibility go?" when the user asked where it went (30 Nov 2026).

A sample the user types (`[0] [33]`) is the brief, not the finished screen: design how it looks — size, colour, zero state, meaning on hover — and show that; the org chart plan pasted `[ขึ้นตรง] [รวม]` literally and the user had to ask how it would actually show (14 Dec 2026).

"Let admins adjust X" means a control on the Role screen for every X the user named, checked item by item against their picture before calling it done — the BCD work split only the customer tabs BCD had to lose, so 9 tabs had no permission and the Role screen had no per-tab setting at all (2 Dec 2026).

"Staff see only X" includes the menus `menu.tsx` opens to everyone (no `permissions`, or `notification.read` / `request.read`): give each its own code instead of listing them as a risk — prod's permission SQL shipped with 16 such menus noted under ความเสี่ยง, and the user had to ask twice (2 Dec 2026).

A deck or any new visual surface runs impeccable's whole path — `init` (PRODUCT.md) → `new-work.md` direction roll → rendered previews the user picks from — before code, and carries only what the brief and the user's picked option name: the CRM booth deck shipped as plain bordered boxes after only `craft-floor.md` was read, with a CR-01…16 slide from an option the user had not chosen (23 Nov 2026).

"Add a switch in X" starts by opening every screen the name could mean, listing what each already switches (which records, which channel), and giving one answer that stays put — the email on/off for action notifications was placed on ข้อความแจ้งเตือน, then กติกาแจ้งเตือน, then back, across four turns, because the rule cards' existing switch was read only after the user pointed at it (15 Dec 2026).

A risk seen while writing is reported in that same message and settled before any push — never left for a later check that may be skipped; and a question the user asks is answered in words first, a button never stands in for the answer. The request page imported `@ant-design/icons` into a server component: the missing "use client" was noticed, written off as "the build will show it", the build was then skipped, prod's build failed, and the user's "did the hook not help?" was met with a button instead of an answer (15–16 Dec 2026).

## A page must not fetch what its viewer cannot read

Gate every call with `can()` / `canAny()` from `@/lib/session` before making it.
The menu gates *links*; it does nothing for the data a shared page fetches on
the server.

The landing page `/pages` is the one every role opens, and it called
`GET /approvals/inbox` — `@Permissions('approval.decide')` — for everybody. A
plain employee got a guaranteed 403 per page view, a red "โหลดข้อมูลไม่สำเร็จ"
alert on a page where nothing was wrong, and one FORBIDDEN line in the
core-service log each time, burying the real ones.

Skipping the call, not hiding the error, is the fix: an empty result for
someone who cannot decide is the truthful answer. And hide the UI it feeds —
a tab that can only ever read `· 0` looks like a page that failed to load.

**A self-service screen (the user's own settings, e.g. linking LINE) sits behind login only, never a role permission** — the LINE card on `/pages/notifications` (`notification.read`) was unreachable for users without a role; it lives at avatar menu → `/pages/me/line` (20 Nov 2026).

## เลขรัน (run number)
- หน้าที่แสดงไฟล์ ต้องแสดงเลขด้วย `components/ui/file-no.tsx`
- ชื่อกลุ่มเลขรันมาจาก API (`admin/run-numbers/catalog`) ห้ามเขียนรายชื่อซ้ำในหน้าจอ
- ปุ่มลบไฟล์ ใส่ `FileLabel` (ไฟล์เดียวกัน) ใน `description` ของหน้าต่างยืนยัน

## Shell layout (antd `Layout`)

Swapping `<Sider>` for a custom element (e.g. `NavRail`) silently flips antd `Layout` to a
column, pushing the header, content and chat below the viewport → antd only detects a real
`Sider` child → pass `hasSider` on the root `Layout` in `app-shell.tsx`, and walk every chat mode on screen.

## Third-party widget scripts

Page context sent through `window.LibreChatWidgets[publicId]` never reached the visible chat →
App Router StrictMode mounts effects twice and a removed `<script>` still executes, so two v1.js
instances exist → bind to the instance whose `document.currentScript` is this mount's script
(`librechat-widget.tsx`) and `destroy()` the rest; read the vendor script before wiring its API.

## Spacing between antd components

`space-y-*` between antd `Card`s did nothing — the lead-detail cards touched after a "margin fix" → antd's unlayered `margin: 0` reset beats Tailwind v4's `@layer utilities` → stack antd components with `flex flex-col gap-*` on the parent, never `space-y-*` / `mt-*` on the child (31 Oct 2026).

A new backend path a screen calls is added to `CORE_SERVICE_PREFIXES` in `src/lib/backend.ts` in the same commit, and "Cannot GET /api/v1/…" is traced through `serviceUrlFor` before anything is said about deploys — `/admin/notification-email` was missing there, the BFF sent it to user-service, and three replies blamed an old prod build from deploy tags while the user kept saying it was deployed (16 Dec 2026).
