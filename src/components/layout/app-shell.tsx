"use client";

import {
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Grid,
  Layout,
  Splitter,
} from "antd";
import { MenuOutlined } from "@ant-design/icons";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { MenuEntry } from "@/app/configs/menu";
import { updateChatContext } from "@/components/layout/chat/chat-context";
import { ChatPanel } from "@/components/layout/chat/chat-panel";
import { ChatToggleButton } from "@/components/layout/chat/chat-toggle-button";
import {
  signOutChatWidget,
  type ChatWidgetConfig,
} from "@/components/layout/chat/librechat-widget";
import { useChatDock } from "@/components/layout/chat/use-chat-dock";
import { BrandWordmark } from "@/components/layout/brand-wordmark";
import { menuEntryFor, ModuleNav } from "@/components/layout/module-nav";

const APP_NAME = "Connect the Dot";
import { NavRail } from "@/components/layout/nav-rail";
import { CompanySwitcher } from "@/components/layout/company-switcher";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { useMyAvatarUrl } from "@/components/profile/use-my-avatar";
import { messages } from "@/lib/messages";
import { HOME_PATH, ROUTES } from "@/lib/routes";

const { Header, Content, Footer, Sider } = Layout;

const PHONE_WINDOW = "ctd-phone";

/** One phone window: a second click focuses it instead of reloading it, which would drop a live call. */
function openPhoneWindow() {
  const win = window.open("", PHONE_WINDOW, "popup,width=1200,height=800");
  // Null only when the browser blocks popups; a click is a user gesture, so it does not by default.
  if (!win) return;
  if (win.location.href === "about:blank") win.location.href = ROUTES.phone;
  win.focus();
}

const currentYear = new Date().getFullYear();

const LOGOUT_ROUTE = "/api/auth/logout";

export interface ShellCompany {
  id: string;
  name: string;
  /** P6: reachable through the system plane rather than a membership. */
  viaSystem?: boolean;
}

export interface ShellUser {
  displayName: string;
  companies: ShellCompany[];
  activeCompanyId: string | null;
  /** P6: the active company was entered through the system plane. */
  enteredAsSystem: boolean;
}

/**
 * The authenticated shell. Menu entries arrive already filtered by the
 * server against the session's permissions (ROLE-06) — this component only
 * renders what it is given, so a client-side bug cannot reveal an entry the
 * backend would refuse anyway.
 */
export function AppShell({
  user,
  menus,
  canReadNotifications,
  canUsePhoneWorkspace,
  chatWidget,
  children,
}: {
  user: ShellUser;
  menus: MenuEntry[];
  /** SUP-03 — no bell (and no polling) for someone who cannot read the inbox. */
  canReadNotifications: boolean;
  /** `phone.workspace.use` — no button and no panel without it. */
  canUsePhoneWorkspace: boolean;
  /** Null when the LibreChat env is unset — the panel says so instead. */
  chatWidget: ChatWidgetConfig | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const screens = Grid.useBreakpoint();
  const [navOpen, setNavOpen] = useState(false);
  const chat = useChatDock();
  // The shell outlives every page, so it asks once and then listens for changes.
  const avatarUrl = useMyAvatarUrl();
  const phoneNav = canUsePhoneWorkspace
    ? { open: false, onToggle: openPhoneWindow }
    : undefined;

  useEffect(() => {
    const entry = menuEntryFor(pathname, menus);
    const title = entry?.label ?? pathname;
    // Every page shared one tab title; the menu already knows each page's name.
    document.title = entry ? `${entry.label} | ${APP_NAME}` : APP_NAME;
    const lines = [
      messages.chat.context.page(title),
      entry?.group ? messages.chat.context.group(entry.group) : null,
      messages.chat.context.url(pathname),
    ];
    updateChatContext(
      {
        id: entry?.href ?? pathname,
        type: "page",
        title,
        content: lines.filter((line) => line !== null).join("\n"),
      },
      "page",
    );
  }, [pathname, menus]);

  // Below `lg` the Sider is already collapsed — two panes would leave neither
  // usable, so the panel covers the screen instead.
  const isDesktop = !!screens.lg;

  async function onLogoutClick(event: React.MouseEvent<HTMLAnchorElement>) {
    // Revoke the chat widget's session first; the navigation would cut its iframe off.
    event.preventDefault();
    await signOutChatWidget();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a route handler, must leave the SPA (AUTH-03)
    window.location.href = LOGOUT_ROUTE;
  }

  const avatarDropdownItems = [
    {
      key: "my-profile",
      label: <Link href={ROUTES.myProfile}>{messages.nav.myProfile}</Link>,
    },
    {
      key: "logout",
      label: (
        // A plain link, not a fetch: logout has to leave the SPA and pass
        // through Keycloak's end-session endpoint (AUTH-03).
        <a
          href={LOGOUT_ROUTE}
          className="text-red-500"
          onClick={onLogoutClick}
        >
          {messages.nav.logout}
        </a>
      ),
    },
  ];

  const isExpanded = isDesktop && chat.mode === "expanded";

  function onRailNavigate(href: string) {
    // Leave the full-width chat so the page just opened is actually visible.
    chat.dock();
    router.push(href);
  }

  const chatPanel = (
    <ChatPanel
      widget={chatWidget}
      mode={chat.mode}
      canExpand={isDesktop}
      onClose={chat.close}
      onExpand={chat.expand}
      onDock={chat.dock}
    />
  );

  return (
    // The shell is exactly one viewport tall; scrolling belongs to the menu
    // and the content, never to the page.
    // `hasSider`: antd only detects a real <Sider> child, and NavRail is not one.
    <Layout hasSider className="h-screen overflow-hidden">
      {/* Hidden by CSS below `lg` rather than by `useBreakpoint`, which the
          server cannot know — a JS switch would flash the layout on hydration. */}
      {isExpanded ? (
        <NavRail
          className="max-lg:hidden!"
          menus={menus}
          pathname={pathname}
          onNavigate={onRailNavigate}
        />
      ) : (
        <Sider
          width={280}
          className="max-lg:hidden!"
          classNames={{ body: "flex h-full flex-col" }}
        >
          <div className="flex h-14 w-full shrink-0 items-center border-b border-[var(--app-border)] px-4">
            <h1 className="m-0 leading-none">
              {/* The wordmark is a picture of the name, so the link carries it. */}
              <Link
                href={HOME_PATH}
                aria-label={messages.app.name}
                className="block"
              >
                <BrandWordmark className="block h-9 w-auto" />
              </Link>
            </h1>
          </div>

          <ModuleNav
            menus={menus}
            pathname={pathname}
            onNavigate={(href) => router.push(href)}
            shortcut
            phone={phoneNav}
          />
        </Sider>
      )}

      <Drawer
        open={navOpen}
        placement="left"
        size={280}
        title={
          <>
            <span className="sr-only">{messages.app.name}</span>
            <BrandWordmark className="block h-8 w-auto" />
          </>
        }
        styles={{ body: { padding: 0, display: "flex", flexDirection: "column" } }}
        onClose={() => setNavOpen(false)}
      >
        <ModuleNav
          menus={menus}
          pathname={pathname}
          onNavigate={(href) => {
            setNavOpen(false);
            router.push(href);
          }}
          phone={
            phoneNav && {
              open: false,
              onToggle: () => {
                setNavOpen(false);
                openPhoneWindow();
              },
            }
          }
        />
      </Drawer>

      {/* min-w-0 keeps a wide table from pushing the Sider off-screen. */}
      <Layout className="min-w-0 flex-1">
        {/* Spans content and chat, so the chat button stays put in every mode. */}
        <Header
          style={{ padding: 0 }}
          className="z-10 shrink-0 border-b border-[var(--app-border)] bg-white"
        >
          <div className="mx-3 flex h-full items-center justify-between gap-2 md:mx-4">
            <Button
              type="text"
              className="lg:hidden!"
              icon={<MenuOutlined />}
              aria-label={messages.nav.openMenu}
              onClick={() => setNavOpen(true)}
            />
            <CompanySwitcher
              companies={user.companies}
              activeCompanyId={user.activeCompanyId}
            />
            <div className="flex shrink-0 items-center gap-2 md:gap-3">
              <ChatToggleButton open={chat.isOpen} onClick={chat.toggle} />
              <span
                aria-hidden
                className="h-6 w-px bg-[var(--app-border)] max-md:hidden"
              />
              {canReadNotifications && <NotificationBell />}
              <span className="text-sm text-gray-700 max-md:hidden">
                {user.displayName}
              </span>
              <Dropdown
                menu={{ items: avatarDropdownItems }}
                trigger={["click"]}
              >
                <Avatar
                  src={avatarUrl}
                  alt={messages.profile.photo.alt(user.displayName)}
                  className="cursor-pointer bg-[var(--app-primary-soft)]! font-semibold text-[var(--app-primary)]!"
                >
                  {user.displayName.charAt(0)}
                </Avatar>
              </Dropdown>
            </div>
          </div>
        </Header>

        {/* Both panels always render: swapping the tree on toggle would remount
            `children` (losing form state) and the widget (losing the conversation). */}
        <div className="relative flex min-h-0 flex-1">
          <Splitter
            className="min-w-0 flex-1"
            classNames={{ dragger: chat.isOpen ? undefined : "hidden!" }}
            {...chat.splitter}
          >
            <Splitter.Panel className="relative overflow-hidden!">
              {/* The app's only scroll region: viewport height minus the header. */}
              <Content className="h-full overflow-y-auto">
                <div className="p-3 md:p-6">
                  {user.enteredAsSystem && (
                    <div
                      role="status"
                      className="mb-4 rounded-md border-l-4 border-[var(--app-warning)] bg-[color-mix(in_srgb,var(--app-warning)_12%,white)] px-4 py-2 text-[var(--app-text)]"
                    >
                      {messages.nav.enteredAsSystem(
                        user.companies.find((c) => c.id === user.activeCompanyId)?.name ?? "",
                      )}
                    </div>
                  )}
                  {children}
                </div>

                <Footer className="text-center">
                  {messages.app.name} ©{currentYear}
                </Footer>
              </Content>

              {chat.isSnapPreview && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/80 p-4 text-center font-medium text-[var(--app-text-muted)]">
                  {messages.chat.snapHint}
                </div>
              )}
            </Splitter.Panel>

            <Splitter.Panel {...chat.chatPanel}>
              {chat.hasOpened && isDesktop && chatPanel}
            </Splitter.Panel>
          </Splitter>

          {/* The floating card (phone-widget.tsx) is hidden, not deleted: the phone opens in its own window (/phone). */}
        </div>
      </Layout>

      <Drawer
        open={chat.isOpen && !isDesktop}
        placement="right"
        size="100%"
        closable={false}
        styles={{ body: { padding: 0 } }}
        onClose={chat.close}
      >
        {chat.hasOpened && !isDesktop && chatPanel}
      </Drawer>
    </Layout>
  );
}
