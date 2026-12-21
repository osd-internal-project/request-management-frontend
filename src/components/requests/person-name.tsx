"use client";

import { useState } from "react";
import { Button, Modal } from "antd";
import type { RequestPerson } from "@/lib/api/types";
import { messages } from "@/lib/messages";

/** First letter of the name itself, past a Thai title. */
function initialOf(name: string): string {
  return name.replace(/^(นางสาว|นาง|นาย)/, "").trim().charAt(0);
}

/**
 * A name in ผู้เกี่ยวข้อง that opens the person's employee card (21 Dec 2026).
 *
 * The card shows only role and name; position, team and how to reach them
 * live here, one click away, instead of five or six lines per person.
 * A field the person has no value for is left out rather than dashed.
 */
export function PersonName({ person }: { readonly person: RequestPerson }) {
  const [open, setOpen] = useState(false);
  const m = messages.requestDetail.personModal;

  const rows: { label: string; value: string; href?: string }[] = [
    { label: m.position, value: person.position ?? "" },
    { label: m.team, value: person.orgUnit?.name ?? "" },
    { label: m.extension, value: person.extension ?? "" },
    {
      label: m.phone,
      value: person.phone ?? "",
      href: person.phone ? `tel:${person.phone}` : undefined,
    },
    {
      label: m.email,
      value: person.email ?? "",
      href: person.email ? `mailto:${person.email}` : undefined,
    },
  ].filter((row) => row.value);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer border-0 bg-transparent p-0 text-left text-sm text-[var(--app-primary)] underline-offset-[3px] hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-primary)]"
      >
        {person.displayName}
      </button>

      <Modal
        open={open}
        title={m.title}
        width={440}
        onCancel={() => setOpen(false)}
        footer={
          <Button onClick={() => setOpen(false)}>{m.close}</Button>
        }
      >
        <div className="flex flex-col gap-4 py-1">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[var(--app-primary-soft)] text-lg font-semibold text-[var(--app-primary)]"
            >
              {initialOf(person.displayName)}
            </span>
            <div className="min-w-0">
              <div className="text-base font-semibold">{person.displayName}</div>
              {person.employeeId && (
                <div className="text-[13px] text-[var(--app-text-muted)]">
                  {person.employeeId}
                </div>
              )}
            </div>
          </div>

          {rows.length > 0 && (
            <dl className="m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
              {rows.map((row) => (
                <div key={row.label} className="contents">
                  <dt className="text-[var(--app-text-muted)]">{row.label}</dt>
                  <dd className="m-0 min-w-0 break-words">
                    {row.href ? <a href={row.href}>{row.value}</a> : row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Modal>
    </>
  );
}
