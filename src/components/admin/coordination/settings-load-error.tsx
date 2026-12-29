"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "antd";
import { messages } from "@/lib/messages";

export function SettingsLoadError({ detail }: { readonly detail: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Alert
      type="error"
      showIcon
      title={messages.coordinationSettings.loadFailed}
      description={detail}
      action={
        <Button
          loading={pending}
          onClick={() => startTransition(() => router.refresh())}
        >
          {messages.common.retry}
        </Button>
      }
    />
  );
}
