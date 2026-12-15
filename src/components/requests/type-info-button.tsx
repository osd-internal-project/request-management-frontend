"use client";

import { Popover } from "antd";
import { InfoCircleOutlined } from "@ant-design/icons";

/**
 * The ⓘ beside a request's type name: a click opens what the type is for.
 * A client file of its own because the request page is a server component,
 * and `@ant-design/icons` cannot be imported there.
 */
export function TypeInfoButton({
  label,
  description,
}: {
  /** Read out for the button, which shows only the icon. */
  readonly label: string;
  readonly description: string;
}) {
  return (
    <Popover
      trigger="click"
      placement="bottomLeft"
      content={
        <p className="m-0 max-w-sm text-sm whitespace-pre-wrap">{description}</p>
      }
    >
      <button
        type="button"
        aria-label={label}
        className="-mx-2 grid size-11 cursor-pointer place-items-center rounded-full border-0 bg-transparent p-0 text-base text-[var(--app-text-muted)] hover:text-[var(--app-primary)] md:size-8"
      >
        <InfoCircleOutlined />
      </button>
    </Popover>
  );
}
