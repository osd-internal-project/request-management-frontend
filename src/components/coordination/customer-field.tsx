"use client";

import { useEffect, useState } from "react";
import { App, Button, Input, Select } from "antd";
import Text from "antd/es/typography/Text";
import { appApi } from "@/lib/api/client";
import type { CustomerContext } from "@/lib/api/call-logs/types";
import { messages } from "@/lib/messages";
import { isRegistered, type PickedCustomer } from "./call-log-values";
import { branchOf } from "./format";

const m = messages.callLogs.form;

const MIN_SEARCH = 2;
const SEARCH_DELAY_MS = 300;

/** The part of `GET /customers` a result line shows. */
interface Found {
  id: string;
  customerCode: string;
  nameTh: string;
  branchCode: string;
  branchName: string | null;
  taxId?: string | null;
  segments: { value: { nameTh: string } }[];
}

const describe = (customer: {
  code: string;
  branchCode: string;
  branchName: string | null;
  groups: readonly string[];
  taxId?: string | null;
}) =>
  [
    branchOf(customer),
    customer.code,
    customer.groups.length > 0 && m.groupOf(customer.groups.join(", ")),
    customer.taxId && m.taxId(customer.taxId),
  ]
    .filter(Boolean)
    .join(" ");

/**
 * Finds a customer by phone, name, contact or tax number, or keeps the typed
 * name when nobody matches. Someone who may not read the register types a name.
 */
export function CustomerField({
  value,
  canSearch,
  onChange,
}: {
  readonly value: PickedCustomer | null;
  readonly canSearch: boolean;
  readonly onChange: (customer: PickedCustomer | null) => void;
}) {
  const { message } = App.useApp();
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ text: string; rows: Found[] } | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const wanted = text.trim();

  useEffect(() => {
    if (wanted.length < MIN_SEARCH) return;
    let live = true;
    const timer = setTimeout(() => {
      void appApi<{ data: Found[] }>(
        `customers?search=${encodeURIComponent(wanted)}&page_size=20`,
      ).then((result) => {
        if (!live) return;
        if (result.ok) setFound({ text: wanted, rows: result.data.data });
        else message.error(result.message);
      });
    }, SEARCH_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [wanted, message]);

  if (value && (canSearch || isRegistered(value))) {
    const registered = isRegistered(value) ? value : null;
    return (
      <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--app-border)] bg-[var(--app-surface-sunken)] px-3 py-2">
        <span className="min-w-0">
          <span className="block font-medium break-words">
            {registered?.name ?? ("unlisted" in value && value.unlisted)}
          </span>
          <Text type="secondary" className="text-xs">
            {registered ? describe(registered) : m.notRegistered}
          </Text>
        </span>
        <Button type="link" onClick={() => onChange(null)}>
          {m.change}
        </Button>
      </div>
    );
  }

  if (!canSearch) {
    return (
      <Input
        aria-label={m.typeCustomer}
        placeholder={m.typeCustomer}
        maxLength={255}
        value={value && "unlisted" in value ? value.unlisted : ""}
        onChange={(event) =>
          onChange(
            event.target.value ? { unlisted: event.target.value } : null,
          )
        }
      />
    );
  }

  async function pick(id: string) {
    if (id === TYPED) return onChange({ unlisted: wanted });
    setLoading(true);
    const result = await appApi<CustomerContext>(`coordination/customers/${id}`);
    setLoading(false);
    if (result.ok) onChange(result.data);
    else message.error(result.message);
  }

  const settled = found?.text === wanted;
  return (
    <Select<string>
      showSearch
      className="w-full"
      aria-label={m.findCustomer}
      placeholder={m.findCustomerHint}
      value={null}
      loading={loading}
      searchValue={text}
      onSearch={setText}
      onSelect={(id) => void pick(id)}
      filterOption={false}
      notFoundContent={
        wanted.length < MIN_SEARCH ? m.typeMore : m.searching
      }
      options={
        wanted.length >= MIN_SEARCH && settled
          ? [
              ...found.rows.map((row) => ({
                value: row.id,
                label: (
                  <ResultLine
                    title={row.nameTh}
                    hint={describe({
                      ...row,
                      code: row.customerCode,
                      groups: row.segments.map(({ value }) => value.nameTh),
                    })}
                  />
                ),
              })),
              {
                value: TYPED,
                label: (
                  <ResultLine title={m.useName(wanted)} hint={m.useNameHint} />
                ),
              },
            ]
          : []
      }
    />
  );
}

const TYPED = "typed";

function ResultLine({
  title,
  hint,
}: {
  readonly title: string;
  readonly hint: string;
}) {
  return (
    <span className="block whitespace-normal">
      <span className="block font-medium">{title}</span>
      <span className="block text-xs text-[var(--app-text-secondary)]">
        {hint}
      </span>
    </span>
  );
}
