"use client";

import { useState } from "react";
import { Alert, App, Avatar, Button, Popconfirm, Tag } from "antd";
import Text from "antd/es/typography/Text";
import { useRouter } from "next/navigation";
import {
  startLineLink,
  unlinkLine,
  type LineLinkStatus,
} from "@/lib/api/line";
import { messages } from "@/lib/messages";
import { Section } from "@/components/profile/panel";

const ml = messages.notifications.line;
/**
 * LINE's own green, used only on the button that leaves for LINE Login. The
 * label on it is dark: white on this green is 2.3:1, too faint to read.
 */
const LINE_GREEN = "#06C755";

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * The user's own LINE in the active company: link through LINE Login, see
 * which LINE it is, add the OA if they have not, unlink. `result` is the
 * `?line=` the callback route redirected back with.
 *
 * A section of the profile page, headed with the company's name: the link is
 * one per (person, company), so the same person sees "not linked" after
 * switching company, and the heading is what says why.
 */
export function LineLinkSection({
  status,
  result,
  companyName,
}: {
  readonly status: LineLinkStatus;
  readonly result: string | null;
  readonly companyName: string;
}) {
  const { message } = App.useApp();
  const router = useRouter();
  const [busy, setBusy] = useState<"link" | "unlink" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function link() {
    setBusy("link");
    setError(null);
    const response = await startLineLink();
    if (!response.ok) {
      setBusy(null);
      setError(response.message);
      return;
    }
    window.location.href = response.data.url;
  }

  async function unlink() {
    setBusy("unlink");
    const response = await unlinkLine();
    setBusy(null);
    if (!response.ok) return setError(response.message);
    message.success(ml.unlinked);
    router.replace("?");
    router.refresh();
  }

  const linked = status.linked;
  const oa = status.oa_basic_id;
  const tag = linked ? (
    linked.is_friend ? (
      <Tag color="success">{ml.tagLinked}</Tag>
    ) : (
      <Tag color="warning">{ml.tagNotFriend}</Tag>
    )
  ) : status.configured ? (
    <Tag>{ml.tagNone}</Tag>
  ) : null;

  return (
    <Section id="profile-line" title={ml.titleFor(companyName)} extra={tag}>
      <div className="flex flex-col gap-3 text-sm">
        {result && (
          <Alert
            type={result === "ok" ? "success" : "warning"}
            showIcon
            title={ml.results[result] ?? ml.results.LINE_ERROR}
          />
        )}
        {error && <Alert type="error" showIcon title={error} />}

        {!status.configured && !linked && (
          <Text type="secondary" className="block text-xs">
            {ml.notConfigured}
          </Text>
        )}

        {status.configured && !linked && (
          <>
            <Text type="secondary" className="block text-xs">
              {ml.intro}
            </Text>
            <Button
              block
              type="primary"
              loading={busy === "link"}
              onClick={() => void link()}
              style={{
                background: LINE_GREEN,
                borderColor: LINE_GREEN,
                color: "var(--app-text)",
                fontWeight: 600,
              }}
            >
              {busy === "link" ? ml.linking : ml.link}
            </Button>
            <Text type="secondary" className="block text-xs">
              {ml.multiCompany}
            </Text>
          </>
        )}

        {linked && (
          <>
            <div className="flex items-center gap-3">
              <Avatar size={40} src={linked.picture_url ?? undefined}>
                {linked.display_name.slice(0, 1)}
              </Avatar>
              <div className="min-w-0">
                <Text strong className="block truncate">
                  {linked.display_name}
                </Text>
                <Text type="secondary" className="block text-xs">
                  {ml.linkedAt(dateTime(linked.linked_at))}
                </Text>
              </div>
            </div>
            {!linked.is_friend && (
              <Alert
                type="warning"
                showIcon
                title={ml.notFriend(oa)}
                description={
                  oa ? (
                    <Button
                      size="small"
                      href={`https://line.me/R/ti/p/${encodeURIComponent(oa)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {ml.addFriend}
                    </Button>
                  ) : undefined
                }
              />
            )}
            <Popconfirm
              title={ml.unlinkConfirm}
              okText={ml.unlink}
              okButtonProps={{ danger: true }}
              onConfirm={() => void unlink()}
            >
              <Button
                size="small"
                danger
                loading={busy === "unlink"}
                className="self-start"
              >
                {ml.unlink}
              </Button>
            </Popconfirm>
          </>
        )}
      </div>
    </Section>
  );
}
