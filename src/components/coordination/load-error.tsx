"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "antd";
import { messages } from "@/lib/messages";

/** A page whose data could not be read, with a way to try again. */
export function LoadError({
  title,
  detail,
}: {
  readonly title: string;
  readonly detail?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Alert
      type="error"
      showIcon
      title={title}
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
