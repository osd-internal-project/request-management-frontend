"use client";

import { useRef, useState, type ReactNode } from "react";
import { Button } from "antd";
import Text from "antd/es/typography/Text";
import { Paperclip, X } from "lucide-react";
import { messages } from "@/lib/messages";

const m = messages.callLogs.files;

const EXTENSIONS = [
  "jpg",
  "jpeg",
  "gif",
  "png",
  "pdf",
  "zip",
  "docx",
  "xlsx",
  "pptx",
];
const MAX_FILES = 10;
const MAX_BYTES = 25 * 1024 * 1024;

/**
 * The files that may go up, and why the others may not. Too many at once
 * refuses the whole pick; otherwise the good ones are kept. The backend checks
 * the same rules again, and the bytes with them.
 */
function sort(
  picked: readonly File[],
  taken: readonly string[],
  /** Already picked, going up in the same upload. */
  waiting: number,
): { files: File[]; problem: string | null } {
  const together = waiting + picked.length;
  if (together > MAX_FILES) return { files: [], problem: m.tooMany(together) };

  const names = new Set(taken.map((name) => name.toLowerCase()));
  const files: File[] = [];
  const badType: string[] = [];
  const tooBig: string[] = [];
  const duplicate: string[] = [];
  for (const file of picked) {
    const name = file.name.toLowerCase();
    const extension = name.includes(".") ? name.split(".").pop() : undefined;
    if (!extension || !EXTENSIONS.includes(extension)) badType.push(file.name);
    else if (file.size > MAX_BYTES) tooBig.push(file.name);
    else if (names.has(name)) duplicate.push(file.name);
    else {
      names.add(name);
      files.push(file);
    }
  }
  const problems = [
    badType.length && m.badType(badType.join(", ")),
    tooBig.length && m.tooBig(tooBig.join(", ")),
    duplicate.length && m.duplicate(duplicate.join(", ")),
  ].filter(Boolean);
  return { files, problem: problems.join(" · ") || null };
}

/** The attach button with its rules, and what was refused last time. */
export function AttachButton({
  taken,
  waiting = 0,
  label = m.attach,
  busy = false,
  onPick,
}: {
  /** Names already on the record. */
  readonly taken: readonly string[];
  /** Files picked before these that will go up with them. */
  readonly waiting?: number;
  readonly label?: string;
  readonly busy?: boolean;
  readonly onPick: (files: File[]) => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col items-start gap-1">
      {/* Not antd's Upload: it drops a file outside `accept` without a word. */}
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={EXTENSIONS.map((each) => `.${each}`).join(",")}
        onChange={(event) => {
          const { files, problem } = sort(
            [...(event.target.files ?? [])],
            taken,
            waiting,
          );
          // Emptied so that picking the same file again still counts as a change.
          event.target.value = "";
          setProblem(problem);
          if (files.length) onPick(files);
        }}
      />
      <Button
        icon={<Paperclip size={14} />}
        loading={busy}
        onClick={() => input.current?.click()}
      >
        {label}
      </Button>
      <Text type="secondary" className="text-xs">
        {m.rule}
      </Text>
      {problem && (
        <Text type="danger" role="alert">
          {problem}
        </Text>
      )}
    </div>
  );
}

/** One file: its name (a link once stored), what is under it, and a remove button. */
export function FileChip({
  name,
  href,
  below,
  onRemove,
}: {
  readonly name: string;
  readonly href?: string;
  readonly below?: ReactNode;
  readonly onRemove?: () => void;
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-surface-sunken)] py-1 ps-2 pe-1">
      <Paperclip
        size={14}
        className="shrink-0 text-[var(--app-text-muted)]"
        aria-hidden
      />
      <span className="min-w-0 pe-1">
        {href ? (
          <a
            href={href}
            className="flex min-h-11 items-center break-all md:min-h-0"
          >
            {name}
          </a>
        ) : (
          <span className="block break-all">{name}</span>
        )}
        {below}
      </span>
      {onRemove && (
        <Button
          type="text"
          aria-label={m.remove(name)}
          icon={<X size={14} />}
          onClick={onRemove}
        />
      )}
    </span>
  );
}

/** Files waiting for the record they belong to. */
export function PendingFiles({
  files,
  taken = [],
  onChange,
}: {
  readonly files: readonly File[];
  readonly taken?: readonly string[];
  readonly onChange: (files: File[]) => void;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {files.map((file) => (
            <FileChip
              key={file.name}
              name={file.name}
              onRemove={() => onChange(files.filter((each) => each !== file))}
            />
          ))}
        </div>
      )}
      <AttachButton
        taken={[...taken, ...files.map((file) => file.name)]}
        waiting={files.length}
        onPick={(added) => onChange([...files, ...added])}
      />
    </div>
  );
}
