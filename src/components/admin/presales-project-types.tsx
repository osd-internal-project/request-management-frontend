"use client";

import { useEffect, useState } from "react";
import { Alert, App, Button, Card, Input, Space, Switch, Table } from "antd";
import Text from "antd/es/typography/Text";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";

const m = messages.presales.projectTypes;

interface ProjectTypeRow {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly active: boolean;
}

/**
 * CD-297 — the project types a Pre-Sales request picks from. Add, rename,
 * (de)activate — never delete: submitted requests still name the code.
 */
export function PresalesProjectTypes() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<ProjectTypeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let live = true;
    void appApi<ProjectTypeRow[]>(
      "presales/project-types?include_inactive=true",
    ).then((result) => {
      if (!live) return;
      if (result.ok) setRows(result.data);
      else setError(result.message);
    });
    return () => {
      live = false;
    };
  }, [reload]);

  async function send(
    path: string,
    method: "POST" | "PATCH",
    body: unknown,
  ): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await appApi<ProjectTypeRow>(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    void message.success(m.saved);
    setReload((n) => n + 1);
    return true;
  }

  async function add() {
    const sent = await send("presales/project-types", "POST", {
      code: code.trim(),
      name: name.trim(),
      // New types go to the end of the list the form shows.
      sort_order: ((rows?.length ?? 0) + 1) * 10,
    });
    if (sent) {
      setCode("");
      setName("");
    }
  }

  return (
    <Card size="small" title={m.title}>
      <Text type="secondary" className="mb-3 block text-xs">
        {m.hint}
      </Text>
      <Space wrap className="mb-4">
        <Input
          placeholder={m.code}
          value={code}
          maxLength={30}
          onChange={(e) =>
            setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""))
          }
          style={{ width: 180 }}
          title={m.codeHint}
        />
        <Input
          placeholder={m.name}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          style={{ width: 280 }}
        />
        <Button
          type="primary"
          loading={busy}
          disabled={!code.trim() || !name.trim()}
          onClick={() => void add()}
        >
          {m.add}
        </Button>
      </Space>
      {error && <Alert type="error" showIcon className="mb-3" title={error} />}
      <Table<ProjectTypeRow>
        rowKey="id"
        size="small"
        loading={rows === null}
        dataSource={rows ?? []}
        locale={{ emptyText: m.empty }}
        pagination={false}
        scroll={{ x: 640 }}
        columns={[
          { title: m.code, dataIndex: "code", width: 200 },
          {
            title: m.name,
            dataIndex: "name",
            render: (value: string, row) => (
              <Space.Compact className="w-full">
                <Input
                  value={names[row.id] ?? value}
                  maxLength={120}
                  onChange={(e) =>
                    setNames({ ...names, [row.id]: e.target.value })
                  }
                />
                <Button
                  disabled={!names[row.id]?.trim() || names[row.id] === value}
                  loading={busy}
                  onClick={() =>
                    void send(`presales/project-types/${row.id}`, "PATCH", {
                      name: names[row.id].trim(),
                    })
                  }
                >
                  {m.save}
                </Button>
              </Space.Compact>
            ),
          },
          {
            title: m.active,
            dataIndex: "active",
            width: 130,
            render: (value: boolean, row) => (
              <Switch
                checked={value}
                checkedChildren={m.active}
                unCheckedChildren={m.inactive}
                loading={busy}
                onChange={(next) =>
                  void send(`presales/project-types/${row.id}`, "PATCH", {
                    active: next,
                  })
                }
              />
            ),
          },
        ]}
      />
    </Card>
  );
}
