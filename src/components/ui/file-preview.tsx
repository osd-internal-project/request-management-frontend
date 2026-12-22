"use client";

import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Alert, Button, Image, Modal, Spin, Tabs } from "antd";
import Text from "antd/es/typography/Text";
import { DownloadOutlined } from "@ant-design/icons";
import { messages } from "@/lib/messages";
import { FileNo } from "@/components/ui/file-no";

/**
 * Opens a stored file in the browser instead of only downloading it.
 *
 * The file is read through the same `/api/app/…` URL the download uses, so the
 * backend's permission check is unchanged. Most download endpoints answer with
 * `Content-Disposition: attachment`, which an `<img>`, `<video>` or `<audio>`
 * ignores but an `<iframe>` obeys — so a PDF is fetched and shown from a blob
 * URL, and text and spreadsheets are fetched and drawn here. Nothing the file
 * holds runs as a page on this origin: HTML and SVG-as-document are never
 * framed, an SVG only ever goes into `<img>` (where its script does not run).
 */

export type PreviewKind =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "text"
  | "csv"
  | "sheet"
  | "none";

const BY_EXTENSION: Record<string, PreviewKind> = {
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  bmp: "image",
  avif: "image",
  svg: "image",
  pdf: "pdf",
  mp4: "video",
  webm: "video",
  m4v: "video",
  mov: "video",
  ogv: "video",
  mp3: "audio",
  wav: "audio",
  m4a: "audio",
  aac: "audio",
  oga: "audio",
  ogg: "audio",
  flac: "audio",
  txt: "text",
  log: "text",
  md: "text",
  json: "text",
  xml: "text",
  yaml: "text",
  yml: "text",
  sql: "text",
  csv: "csv",
  tsv: "csv",
  xlsx: "sheet",
  xlsm: "sheet",
};

const SHEET_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The file's type decides the viewer; a generic MIME type falls back to the extension. */
export function previewKind(fileName: string, mimeType?: string | null): PreviewKind {
  const mime = (mimeType ?? "").toLowerCase().split(";")[0].trim();
  if (mime === "application/pdf") return "pdf";
  if (mime === SHEET_MIME) return "sheet";
  if (mime === "text/csv" || mime === "text/tab-separated-values") return "csv";
  if (mime.startsWith("image/")) {
    const ext = extensionOf(fileName);
    return BY_EXTENSION[ext] === "image" || !ext ? "image" : (BY_EXTENSION[ext] ?? "none");
  }
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "text/html") return "none"; // never rendered here, and not shown as source either
  if (mime.startsWith("text/") || mime === "application/json") {
    return BY_EXTENSION[extensionOf(fileName)] === "csv" ? "csv" : "text";
  }
  return BY_EXTENSION[extensionOf(fileName)] ?? "none";
}

function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot < 0 ? "" : fileName.slice(dot + 1).toLowerCase();
}

/** Read whole into the browser, so each kind that is fetched has a ceiling. */
const FETCH_LIMIT: Partial<Record<PreviewKind, number>> = {
  pdf: 100 * 1024 * 1024,
  text: 2 * 1024 * 1024,
  csv: 5 * 1024 * 1024,
  sheet: 15 * 1024 * 1024,
};
const MAX_ROWS = 500;
const MAX_COLUMNS = 60;

function sizeLabel(bytes: number): string {
  return bytes >= 1_048_576
    ? `${Math.round(bytes / 1_048_576)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}

/**
 * The file name as a link: a click previews it, and the `href` is still the
 * download — so ctrl/⌘-click, middle-click and "save link as" behave as before.
 */
export function FilePreviewLink({
  href,
  fileName,
  fileNo,
  mimeType,
  sizeBytes,
  className,
  title,
  children,
}: {
  readonly href: string;
  readonly fileName: string;
  readonly fileNo?: string | null;
  readonly mimeType?: string | null;
  readonly sizeBytes?: number | null;
  readonly className?: string;
  readonly title?: string;
  readonly children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  function onClick(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    setOpen(true);
  }

  return (
    <>
      <a href={href} className={className} title={title ?? fileName} onClick={onClick}>
        {children ?? fileName}
      </a>
      <FilePreviewModal
        open={open}
        onClose={() => setOpen(false)}
        href={href}
        fileName={fileName}
        fileNo={fileNo}
        mimeType={mimeType}
        sizeBytes={sizeBytes}
      />
    </>
  );
}

export function FilePreviewModal({
  open,
  onClose,
  href,
  fileName,
  fileNo,
  mimeType,
  sizeBytes,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly href: string;
  readonly fileName: string;
  readonly fileNo?: string | null;
  readonly mimeType?: string | null;
  readonly sizeBytes?: number | null;
}) {
  const m = messages.filePreview;
  return (
    <Modal
      open={open}
      onCancel={onClose}
      destroyOnHidden
      centered
      width="min(1100px, 94vw)"
      title={
        <>
          <span className="block truncate pr-6">{fileName}</span>
          <FileNo value={fileNo} />
        </>
      }
      footer={[
        <Button key="close" onClick={onClose}>
          {m.close}
        </Button>,
        <Button key="download" type="primary" icon={<DownloadOutlined />} href={href} download={fileName}>
          {m.download}
        </Button>,
      ]}
    >
      {open && (
        <PreviewBody
          href={href}
          fileName={fileName}
          kind={previewKind(fileName, mimeType)}
          sizeBytes={sizeBytes ?? null}
        />
      )}
    </Modal>
  );
}

function PreviewBody({
  href,
  fileName,
  kind,
  sizeBytes,
}: {
  readonly href: string;
  readonly fileName: string;
  readonly kind: PreviewKind;
  readonly sizeBytes: number | null;
}) {
  const m = messages.filePreview;
  const [failed, setFailed] = useState(false);
  const limit = FETCH_LIMIT[kind];

  if (kind === "none") return <Unavailable text={m.unsupported} />;
  if (limit && sizeBytes && sizeBytes > limit) {
    return <Unavailable text={m.tooLarge(sizeLabel(limit))} />;
  }
  if (failed) return <Unavailable text={kind === "image" ? m.openFailed : m.playError} />;

  switch (kind) {
    case "image":
      return (
        <div className="flex min-h-[40vh] items-center justify-center rounded-lg bg-black/[0.03] p-2">
          <Image
            src={href}
            alt={fileName}
            className="max-h-[70vh] object-contain"
            onError={() => setFailed(true)}
          />
        </div>
      );
    case "video":
      return (
        <video
          controls
          preload="metadata"
          src={href}
          className="max-h-[72vh] w-full rounded-lg bg-black"
          onError={() => setFailed(true)}
        />
      );
    case "audio":
      return (
        <div className="py-6">
          <audio controls preload="metadata" src={href} className="w-full" onError={() => setFailed(true)} />
        </div>
      );
    default:
      return <FetchedPreview href={href} kind={kind} fileName={fileName} limit={limit ?? Infinity} />;
  }
}

type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "pdf"; url: string }
  | { state: "text"; text: string }
  | { state: "grid"; sheets: Grid[] };

interface Grid {
  name: string;
  rows: string[][];
  totalRows: number;
}

function FetchedPreview({
  href,
  kind,
  fileName,
  limit,
}: {
  readonly href: string;
  readonly kind: PreviewKind;
  readonly fileName: string;
  readonly limit: number;
}) {
  const m = messages.filePreview;
  const [loaded, setLoaded] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    const abort = new AbortController();
    let objectUrl: string | null = null;

    (async () => {
      try {
        const response = await fetch(href, { signal: abort.signal, cache: "no-store" });
        if (!response.ok) throw new Error(await errorMessage(response));
        const declared = Number(response.headers.get("content-length") ?? 0);
        if (declared > limit) throw new Error(m.tooLarge(sizeLabel(limit)));
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength > limit) throw new Error(m.tooLarge(sizeLabel(limit)));
        if (abort.signal.aborted) return;

        if (kind === "pdf") {
          // Typed here, not by the server, so the frame can only ever be the PDF viewer.
          objectUrl = URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }));
          setLoaded({ state: "pdf", url: objectUrl });
        } else if (kind === "sheet") {
          setLoaded({ state: "grid", sheets: await readWorkbook(buffer) });
        } else if (kind === "csv") {
          const text = decodeText(buffer);
          const tab = extensionOf(fileName) === "tsv" || text.split("\n", 1)[0].includes("\t");
          const rows = parseDelimited(text, tab ? "\t" : guessDelimiter(text));
          setLoaded({
            state: "grid",
            sheets: [{ name: fileName, rows: rows.slice(0, MAX_ROWS), totalRows: rows.length }],
          });
        } else {
          setLoaded({ state: "text", text: prettyText(decodeText(buffer), fileName) });
        }
      } catch (error) {
        if (abort.signal.aborted) return;
        setLoaded({
          state: "error",
          message: error instanceof Error && error.message ? error.message : m.openFailed,
        });
      }
    })();

    return () => {
      abort.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [href, kind, fileName, limit, m]);

  switch (loaded.state) {
    case "loading":
      return (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Spin description={m.loading}>
            <div className="h-16 w-40" />
          </Spin>
        </div>
      );
    case "error":
      return <Unavailable text={loaded.message} />;
    case "pdf":
      return (
        <iframe
          src={loaded.url}
          title={fileName}
          className="h-[75vh] w-full rounded-lg border border-black/10"
        />
      );
    case "text":
      return loaded.text.trim() ? (
        <pre className="m-0 max-h-[72vh] overflow-auto rounded-lg bg-black/[0.03] p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap break-words">
          {loaded.text}
        </pre>
      ) : (
        <Unavailable text={m.emptyFile} />
      );
    case "grid":
      return <SheetTabs sheets={loaded.sheets} />;
  }
}

function SheetTabs({ sheets }: { readonly sheets: readonly Grid[] }) {
  if (sheets.length === 1) return <GridTable grid={sheets[0]} />;
  return (
    <Tabs
      size="small"
      items={sheets.map((grid, index) => ({
        key: String(index),
        label: grid.name,
        children: <GridTable grid={grid} />,
      }))}
    />
  );
}

function GridTable({ grid }: { readonly grid: Grid }) {
  const m = messages.filePreview;
  if (!grid.rows.length) return <Unavailable text={m.emptySheet} />;
  const width = Math.min(
    Math.max(...grid.rows.map((row) => row.length)),
    MAX_COLUMNS,
  );
  const letters = Array.from({ length: width }, (_, index) => columnLetter(index));

  return (
    <div className="flex flex-col gap-2">
      <div className="max-h-[68vh] overflow-auto rounded-lg border border-black/10">
        <table className="border-collapse text-[13px]">
          <thead className="sticky top-0 z-10 bg-[#fafafa]">
            <tr>
              <th className="sticky left-0 z-20 min-w-10 border-r border-b border-black/10 bg-[#fafafa]" />
              {letters.map((letter) => (
                <th
                  key={letter}
                  className="border-r border-b border-black/10 px-2 py-1 font-medium text-black/50"
                >
                  {letter}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <td className="sticky left-0 border-r border-b border-black/10 bg-[#fafafa] px-2 py-1 text-right text-black/45">
                  {rowIndex + 1}
                </td>
                {letters.map((letter, col) => (
                  <td
                    key={letter}
                    className="max-w-[320px] border-r border-b border-black/5 px-2 py-1 align-top whitespace-pre-wrap"
                  >
                    {row[col] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {grid.totalRows > grid.rows.length && (
        <Text type="secondary" className="text-xs">
          {m.truncatedRows(grid.rows.length, grid.totalRows)}
        </Text>
      )}
    </div>
  );
}

function Unavailable({ text }: { readonly text: string }) {
  return (
    <div className="flex min-h-[24vh] items-center justify-center">
      <Alert type="info" showIcon title={text} />
    </div>
  );
}

// --- reading ---------------------------------------------------------------------

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    if (typeof body.message === "string" && body.message) return body.message;
  } catch {
    /* not JSON */
  }
  return messages.filePreview.openFailed;
}

/** UTF-8 first; a Thai file saved by older Windows tools is TIS-620 (windows-874). */
function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-874").decode(buffer);
  }
}

function prettyText(text: string, fileName: string): string {
  if (extensionOf(fileName) !== "json") return text;
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

function guessDelimiter(text: string): string {
  const first = text.split("\n", 1)[0];
  return (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ";" : ",";
}

/** RFC 4180: quoted fields may hold the delimiter, newlines and doubled quotes. */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      quoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

async function readWorkbook(buffer: ArrayBuffer): Promise<Grid[]> {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  return workbook.worksheets
    .filter((sheet) => sheet.state !== "hidden" && sheet.state !== "veryHidden")
    .map((sheet) => {
      const columns = Math.min(sheet.actualColumnCount ? sheet.columnCount : 0, MAX_COLUMNS);
      const rows: string[][] = [];
      const last = sheet.rowCount;
      for (let r = 1; r <= Math.min(last, MAX_ROWS); r++) {
        const row = sheet.getRow(r);
        const cells: string[] = [];
        for (let c = 1; c <= columns; c++) cells.push(cellText(row.getCell(c)));
        rows.push(cells);
      }
      // Trailing blank rows are formatting, not data.
      while (rows.length && rows[rows.length - 1].every((cell) => cell === "")) rows.pop();
      return {
        name: sheet.name,
        rows,
        totalRows: last > MAX_ROWS ? Math.max(sheet.actualRowCount, rows.length) : rows.length,
      };
    });
}

function cellText(cell: { value: unknown; text: string }): string {
  const value = cell.value;
  if (value instanceof Date) return formatDate(value);
  if (value && typeof value === "object" && "result" in value) {
    const result = (value as { result?: unknown }).result;
    if (result instanceof Date) return formatDate(result);
    if (result === undefined || result === null) return "";
    if (typeof result === "object" && "error" in result) {
      return String((result as { error: unknown }).error);
    }
    return String(result);
  }
  try {
    return cell.text ?? "";
  } catch {
    return "";
  }
}

/** Excel dates arrive as UTC; show the calendar day, and the time only if it has one. */
function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
  const hasTime = date.getUTCHours() || date.getUTCMinutes() || date.getUTCSeconds();
  return hasTime ? `${day} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` : day;
}

function columnLetter(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}
