"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Input,
  Popconfirm,
  Progress,
  Segmented,
  Table,
  Tag,
  Upload,
} from "antd";
import Text from "antd/es/typography/Text";
import { appApi } from "@/lib/api/client";
import { messages } from "@/lib/messages";

const m = messages.migration;

const CHUNK = 500;
const POLL_MS = 1500;
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

interface KindColumn {
  key: string;
  required: boolean;
  type: string;
  values: string[];
  example: string;
}

interface Kind {
  kind: string;
  order: number;
  after: string[];
  columns: KindColumn[];
}

interface Job {
  id: string;
  kind: string;
  fileName: string;
  status:
    | "uploading"
    | "queued"
    | "running"
    | "checked"
    | "committed"
    | "failed"
    | "cancelled";
  mode: "dry_run" | "commit";
  totalRows: number;
  processedRows: number;
  summary: { create: number; skip: number; error: number; warning: number };
  error: string | null;
  createdAt: string;
}

interface JobRow {
  rowNo: number;
  data: Record<string, string>;
  action: "create" | "skip_duplicate" | "error" | null;
  reasons: string[];
  warnings: string[];
}

interface RowPage {
  page: number;
  pageSize: number;
  total: number;
  items: JobRow[];
}

type RowFilter = "all" | "create" | "skip_duplicate" | "error" | "warning";

const BUSY: Job["status"][] = ["queued", "running"];

const STATUS_COLOR: Record<Job["status"], string | undefined> = {
  uploading: undefined,
  queued: "blue",
  running: "blue",
  checked: "gold",
  committed: "green",
  failed: "red",
  cancelled: undefined,
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** ExcelJS อ่านเซลล์วันที่เป็น Date ที่ตัวเลข UTC คือเวลาบนหน้าจอ Excel. */
function cellText(value: unknown, text: string): string {
  if (value instanceof Date) {
    const date = `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
    const hasTime =
      value.getUTCHours() || value.getUTCMinutes() || value.getUTCSeconds();
    return hasTime
      ? `${date} ${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}`
      : date;
  }
  if (typeof value === "number") return String(value);
  return text.trim();
}

/** "คอลัมน์: รหัส (ค่า)" หรือ "รหัส: ค่า" → ข้อความที่อ่านได้. */
function explain(reason: string): string {
  const at = reason.indexOf(": ");
  const head = at < 0 ? reason : reason.slice(0, at);
  const rest = at < 0 ? "" : reason.slice(at + 2);
  if (m.reasonLabel[head]) return [m.reasonLabel[head], rest].join(" ").trim();
  const [code, ...detail] = rest.split(" ");
  const label = m.reasonLabel[code];
  if (!label) return reason;
  return `${head} — ${label}${detail.length ? ` ${detail.join(" ")}` : ""}`;
}

function saveWorkbook(buffer: ArrayBuffer, name: string) {
  const url = URL.createObjectURL(new Blob([buffer], { type: XLSX_MIME }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * นำเข้าข้อมูลเดิม — หนึ่งไฟล์หนึ่งงาน: อ่าน .xlsx ในเบราว์เซอร์ ส่งแถวเป็นชุด
 * ให้ backend ตรวจ (dry run) แล้วจึงนำเข้าจริงจากแถวชุดเดิม. คอลัมน์ของแม่แบบมาจาก
 * `GET admin/migration/kinds` ที่เดียว หน้านี้ไม่รู้จักคอลัมน์ของชนิดใดเอง.
 */
export function DataMigration() {
  const [kinds, setKinds] = useState<Kind[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [fallbackOwner, setFallbackOwner] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState<{
    kind: string;
    sent: number;
    total: number;
  } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<RowFilter>("all");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<RowPage | null>(null);
  const [acting, setActing] = useState(false);
  // คำตอบของงานที่ปิดไปแล้วต้องไม่ทับตารางของงานที่เปิดอยู่
  const openRef = useRef<string | null>(null);
  useEffect(() => {
    openRef.current = openId;
  }, [openId]);

  const job = jobs.find((item) => item.id === openId) ?? null;
  const busy = job ? BUSY.includes(job.status) : false;

  const loadJobs = useCallback(async () => {
    const result = await appApi<Job[]>("admin/migration/jobs");
    if (result.ok) setJobs(result.data);
    else setError(result.message);
  }, []);

  useEffect(() => {
    void (async () => {
      const result = await appApi<Kind[]>("admin/migration/kinds");
      if (result.ok) setKinds(result.data);
      else setError(result.message);
      await loadJobs();
    })();
  }, [loadJobs]);

  const loadRows = useCallback(
    async (jobId: string, which: RowFilter, at: number) => {
      const query = new URLSearchParams({ page: String(at), page_size: "50" });
      if (which !== "all") query.set("filter", which);
      const result = await appApi<RowPage>(
        `admin/migration/jobs/${jobId}/rows?${query.toString()}`,
      );
      if (result.ok && openRef.current === jobId) setRows(result.data);
    },
    [],
  );

  // ถามความคืบหน้าขณะงานกำลังทำ; จบแล้วโหลดผลรายแถว
  useEffect(() => {
    if (!openId || !busy) return;
    const timer = setInterval(async () => {
      const result = await appApi<Job>(`admin/migration/jobs/${openId}`);
      if (!result.ok) return;
      setJobs((list) =>
        list.map((item) => (item.id === result.data.id ? result.data : item)),
      );
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [openId, busy]);

  useEffect(() => {
    if (!openId || busy) return;
    void loadRows(openId, filter, page);
  }, [openId, busy, filter, page, loadRows]);

  const latestOf = useMemo(() => {
    const map = new Map<string, Job>();
    for (const item of jobs) if (!map.has(item.kind)) map.set(item.kind, item);
    return map;
  }, [jobs]);

  function show(jobId: string) {
    setRows(null);
    setFilter("all");
    setPage(1);
    setOpenId(jobId);
  }

  async function downloadTemplate(kind: Kind) {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(kind.kind);
    sheet.addRow(kind.columns.map((column) => column.key));
    sheet.addRow(kind.columns.map((column) => column.example));
    sheet.getRow(1).font = { bold: true };
    kind.columns.forEach((column, index) => {
      const col = sheet.getColumn(index + 1);
      col.width = Math.max(16, column.key.length + 4);
      col.numFmt = "@"; // ทุกคอลัมน์เป็นข้อความ — กันเลข 0 นำหน้าและวันที่ถูกแปลง
      if (column.required) {
        sheet.getCell(1, index + 1).fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFFDE68A" },
        };
      }
    });
    const notes = workbook.addWorksheet(m.templateSheetNote);
    notes.addRow([m.templateSheetColumns, m.templateSheetNote]);
    notes.getRow(1).font = { bold: true };
    for (const column of kind.columns) {
      notes.addRow([
        column.key,
        [
          column.required ? m.templateRequired : m.templateOptional,
          m.templateTypes[column.type] ?? column.type,
          column.values.length
            ? m.templateValues(column.values.join(", "))
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      ]);
    }
    notes.getColumn(1).width = 30;
    notes.getColumn(2).width = 80;
    saveWorkbook(
      await workbook.xlsx.writeBuffer(),
      `migration-${kind.kind}.xlsx`,
    );
  }

  async function upload(kind: Kind, file: File) {
    setError(null);
    setNotice(null);
    setSending({ kind: kind.kind, sent: 0, total: 0 });
    try {
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet || sheet.rowCount < 2) {
        setError(m.emptyFile);
        return;
      }

      const known = new Set(kind.columns.map((column) => column.key));
      const keyOf = new Map<number, string>();
      const unknown: string[] = [];
      sheet.getRow(1).eachCell((cell, col) => {
        const key = cell.text.trim();
        if (known.has(key)) keyOf.set(col, key);
        else if (key) unknown.push(key);
      });
      const present = new Set(keyOf.values());
      const missing = kind.columns
        .filter((column) => column.required && !present.has(column.key))
        .map((column) => column.key);
      if (missing.length) {
        setError(m.missingColumns(missing.join(", ")));
        return;
      }

      const parsed: { row_no: number; data: Record<string, string> }[] = [];
      sheet.eachRow((row, rowNo) => {
        if (rowNo === 1) return;
        const data: Record<string, string> = {};
        keyOf.forEach((key, col) => {
          const cell = row.getCell(col);
          const text = cellText(cell.value, cell.text ?? "");
          if (text) data[key] = text;
        });
        if (Object.keys(data).length) parsed.push({ row_no: rowNo, data });
      });
      if (!parsed.length) {
        setError(m.emptyFile);
        return;
      }
      if (unknown.length) setNotice(m.unknownColumns(unknown.join(", ")));

      const created = await appApi<Job>("admin/migration/jobs", {
        method: "POST",
        body: JSON.stringify({
          kind: kind.kind,
          file_name: file.name,
          ...(fallbackOwner.trim()
            ? { fallback_owner: fallbackOwner.trim() }
            : {}),
        }),
      });
      if (!created.ok) {
        setError(created.message);
        return;
      }
      for (let i = 0; i < parsed.length; i += CHUNK) {
        const sent = await appApi(
          `admin/migration/jobs/${created.data.id}/rows`,
          {
            method: "POST",
            body: JSON.stringify({ rows: parsed.slice(i, i + CHUNK) }),
          },
        );
        if (!sent.ok) {
          setError(sent.message);
          await loadJobs();
          return;
        }
        setSending({
          kind: kind.kind,
          sent: Math.min(i + CHUNK, parsed.length),
          total: parsed.length,
        });
      }
      const started = await appApi<Job>(
        `admin/migration/jobs/${created.data.id}/start`,
        { method: "POST", body: JSON.stringify({ mode: "dry_run" }) },
      );
      if (!started.ok) setError(started.message);
      await loadJobs();
      show(created.data.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSending(null);
    }
  }

  async function act(path: "start" | "cancel", mode?: Job["mode"]) {
    if (!job) return;
    setActing(true);
    setError(null);
    const result = await appApi<Job>(`admin/migration/jobs/${job.id}/${path}`, {
      method: "POST",
      body: JSON.stringify(mode ? { mode } : {}),
    });
    setActing(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setRows(null);
    setPage(1);
    setJobs((list) =>
      list.map((item) => (item.id === result.data.id ? result.data : item)),
    );
  }

  async function downloadErrors() {
    if (!job) return;
    const kind = kinds.find((item) => item.kind === job.kind);
    if (!kind) return;
    const all: JobRow[] = [];
    for (let at = 1; ; at += 1) {
      const result = await appApi<RowPage>(
        `admin/migration/jobs/${job.id}/rows?filter=error&page=${at}&page_size=1000`,
      );
      if (!result.ok) {
        setError(result.message);
        return;
      }
      all.push(...result.data.items);
      if (all.length >= result.data.total || !result.data.items.length) break;
    }
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(job.kind);
    const keys = kind.columns.map((column) => column.key);
    // หัวคอลัมน์เดิม + เหตุผลไว้ท้าย: แก้แล้วอัปโหลดไฟล์นี้กลับได้เลย
    sheet.addRow([...keys, m.errorsColumn]);
    sheet.getRow(1).font = { bold: true };
    keys.forEach((_, index) => {
      sheet.getColumn(index + 1).numFmt = "@";
    });
    for (const row of all) {
      sheet.addRow([
        ...keys.map((key) => row.data[key] ?? ""),
        row.reasons.map(explain).join(" · "),
      ]);
    }
    saveWorkbook(await workbook.xlsx.writeBuffer(), m.errorsFile(job.kind));
  }

  const resumable =
    job?.mode === "commit" &&
    (job.status === "failed" || job.status === "cancelled");

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <Alert
          type="error"
          showIcon
          closable
          title={error}
          onClose={() => setError(null)}
        />
      )}
      {notice && (
        <Alert
          type="warning"
          showIcon
          closable
          title={notice}
          onClose={() => setNotice(null)}
        />
      )}

      <Card size="small" title={m.kindsTitle}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Text>{m.fallbackOwner}</Text>
            <Input
              className="max-w-64"
              value={fallbackOwner}
              placeholder={m.fallbackOwnerPlaceholder}
              onChange={(event) => setFallbackOwner(event.target.value)}
            />
            <Text type="secondary" className="text-xs">
              {m.fallbackOwnerHint}
            </Text>
          </div>

          <Table<Kind>
            size="small"
            rowKey="kind"
            dataSource={kinds}
            pagination={false}
            columns={[
              { title: m.columns.order, dataIndex: "order", width: 70 },
              {
                title: m.columns.kind,
                dataIndex: "kind",
                render: (kind: string) => (
                  <div className="flex flex-col">
                    <span>{m.kindLabel[kind] ?? kind}</span>
                    <Text type="secondary" className="text-xs">
                      {kind}
                    </Text>
                  </div>
                ),
              },
              {
                title: m.columns.after,
                dataIndex: "after",
                render: (after: string[]) =>
                  after.map((kind) => m.kindLabel[kind] ?? kind).join(", ") ||
                  m.none,
              },
              {
                title: m.columns.latest,
                dataIndex: "kind",
                render: (kind: string) => {
                  if (sending?.kind === kind) {
                    return sending.total
                      ? m.uploading(sending.sent, sending.total)
                      : m.parsing;
                  }
                  const latest = latestOf.get(kind);
                  if (!latest) return m.none;
                  return (
                    <div className="flex flex-wrap items-center gap-1">
                      <Tag color={STATUS_COLOR[latest.status]}>
                        {`${m.modeLabel[latest.mode]} · ${m.statusLabel[latest.status]}`}
                      </Tag>
                      <Button
                        size="small"
                        type="link"
                        onClick={() => show(latest.id)}
                      >
                        {m.open}
                      </Button>
                    </div>
                  );
                },
              },
              {
                title: "",
                dataIndex: "kind",
                width: 210,
                render: (_: string, kind) => (
                  <div className="flex gap-2">
                    <Button
                      size="small"
                      onClick={() => void downloadTemplate(kind)}
                    >
                      {m.template}
                    </Button>
                    <Upload
                      accept=".xlsx"
                      maxCount={1}
                      showUploadList={false}
                      disabled={Boolean(sending)}
                      beforeUpload={(file) => {
                        void upload(kind, file);
                        return false;
                      }}
                    >
                      <Button
                        size="small"
                        type="primary"
                        disabled={Boolean(sending)}
                        loading={sending?.kind === kind.kind}
                      >
                        {m.upload}
                      </Button>
                    </Upload>
                  </div>
                ),
              },
            ]}
          />
        </div>
      </Card>

      {job && (
        <Card
          size="small"
          title={m.jobTitle(m.kindLabel[job.kind] ?? job.kind, job.fileName)}
          extra={
            <Button size="small" type="text" onClick={() => setOpenId(null)}>
              {m.close}
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Tag color={STATUS_COLOR[job.status]}>
                {`${m.modeLabel[job.mode]} · ${m.statusLabel[job.status]}`}
              </Tag>
              <Tag color="green">
                {`${job.status === "committed" ? m.summary.created : m.summary.create} · ${job.summary.create.toLocaleString()}`}
              </Tag>
              <Tag>{`${m.summary.skip} · ${job.summary.skip.toLocaleString()}`}</Tag>
              <Tag color={job.summary.error ? "red" : undefined}>
                {`${m.summary.error} · ${job.summary.error.toLocaleString()}`}
              </Tag>
              <Tag color={job.summary.warning ? "gold" : undefined}>
                {`${m.summary.warning} · ${job.summary.warning.toLocaleString()}`}
              </Tag>
            </div>

            {busy && (
              <div className="flex flex-col gap-1">
                <Progress
                  percent={
                    job.totalRows
                      ? Math.floor((job.processedRows / job.totalRows) * 100)
                      : 0
                  }
                  status="active"
                />
                <Text type="secondary" className="text-xs">
                  {m.progress(job.processedRows, job.totalRows)}
                </Text>
              </div>
            )}
            {job.status === "committed" && (
              <Alert
                type="success"
                showIcon
                title={m.committedNote(job.summary.create)}
              />
            )}
            {job.error && <Alert type="error" showIcon title={job.error} />}
            {resumable && (
              <Alert type="warning" showIcon title={m.partialNote} />
            )}

            <div className="flex flex-wrap gap-2">
              {job.status === "checked" && (
                <Popconfirm
                  title={m.confirmTitle}
                  description={m.confirmBody(
                    job.summary.create,
                    job.summary.error,
                  )}
                  okText={m.confirm}
                  onConfirm={() => void act("start", "commit")}
                >
                  <Button
                    type="primary"
                    loading={acting}
                    disabled={!job.summary.create}
                  >
                    {m.confirm}
                  </Button>
                </Popconfirm>
              )}
              {resumable && (
                <Button
                  type="primary"
                  loading={acting}
                  onClick={() => void act("start", "commit")}
                >
                  {m.resume}
                </Button>
              )}
              {!busy && job.status !== "committed" && !resumable && (
                <Button
                  loading={acting}
                  onClick={() => void act("start", "dry_run")}
                >
                  {m.recheck}
                </Button>
              )}
              {job.status !== "committed" && job.status !== "cancelled" && (
                <Button
                  danger
                  loading={acting}
                  onClick={() => void act("cancel")}
                >
                  {m.cancel}
                </Button>
              )}
              {!busy && job.summary.error > 0 && (
                <Button onClick={() => void downloadErrors()}>
                  {m.downloadErrors}
                </Button>
              )}
            </div>

            {!busy && (
              <>
                <Segmented<RowFilter>
                  value={filter}
                  onChange={(value) => {
                    setFilter(value);
                    setPage(1);
                  }}
                  options={[
                    { value: "all", label: m.filterAll },
                    { value: "error", label: m.summary.error },
                    { value: "warning", label: m.summary.warning },
                    { value: "create", label: m.actionLabel.create },
                    {
                      value: "skip_duplicate",
                      label: m.actionLabel.skip_duplicate,
                    },
                  ]}
                />
                <Table<JobRow>
                  size="small"
                  rowKey="rowNo"
                  loading={!rows}
                  dataSource={rows?.items ?? []}
                  pagination={{
                    current: page,
                    pageSize: 50,
                    total: rows?.total ?? 0,
                    showSizeChanger: false,
                    onChange: setPage,
                  }}
                  columns={[
                    { title: m.columns.row, dataIndex: "rowNo", width: 80 },
                    {
                      title: m.columns.key,
                      dataIndex: "data",
                      ellipsis: true,
                      render: (data: Record<string, string>) =>
                        Object.values(data).slice(0, 3).join(" · "),
                    },
                    {
                      title: m.columns.action,
                      dataIndex: "action",
                      width: 110,
                      render: (action: JobRow["action"]) =>
                        action ? (
                          <Tag
                            color={
                              action === "create"
                                ? "green"
                                : action === "error"
                                  ? "red"
                                  : undefined
                            }
                          >
                            {m.actionLabel[action] ?? action}
                          </Tag>
                        ) : (
                          m.none
                        ),
                    },
                    {
                      title: m.columns.detail,
                      dataIndex: "reasons",
                      render: (reasons: string[], row) => (
                        <div className="flex flex-col">
                          {reasons.map((reason) => (
                            <span key={reason}>{explain(reason)}</span>
                          ))}
                          {row.warnings.map((warning) => (
                            <Text key={warning} type="warning">
                              {explain(warning)}
                            </Text>
                          ))}
                        </div>
                      ),
                    },
                  ]}
                />
              </>
            )}
          </div>
        </Card>
      )}

      <Card size="small" title={m.historyTitle}>
        <Table<Job>
          size="small"
          rowKey="id"
          dataSource={jobs}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          columns={[
            {
              title: m.columns.createdAt,
              dataIndex: "createdAt",
              width: 170,
              render: (value: string) =>
                new Date(value).toLocaleString("th-TH", {
                  dateStyle: "short",
                  timeStyle: "short",
                }),
            },
            {
              title: m.columns.kind,
              dataIndex: "kind",
              render: (kind: string) => m.kindLabel[kind] ?? kind,
            },
            { title: m.columns.file, dataIndex: "fileName", ellipsis: true },
            {
              title: m.columns.status,
              dataIndex: "status",
              render: (status: Job["status"], item) => (
                <Tag color={STATUS_COLOR[status]}>
                  {`${m.modeLabel[item.mode]} · ${m.statusLabel[status]}`}
                </Tag>
              ),
            },
            {
              title: m.columns.rows,
              dataIndex: "totalRows",
              width: 90,
              render: (value: number) => value.toLocaleString(),
            },
            {
              title: m.columns.result,
              dataIndex: "summary",
              render: (summary: Job["summary"]) =>
                `${summary.create.toLocaleString()} / ${summary.skip.toLocaleString()} / ${summary.error.toLocaleString()}`,
            },
            {
              title: "",
              dataIndex: "id",
              width: 80,
              render: (id: string) => (
                <Button size="small" type="link" onClick={() => show(id)}>
                  {m.open}
                </Button>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}
