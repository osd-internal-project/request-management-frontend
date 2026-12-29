"use client";

import { useEffect, useRef, useState } from "react";
import { Alert, Button, Form, Input, InputNumber, Modal, Popconfirm } from "antd";
import { SearchSelect } from "@/components/ui/search-select";
import {
  createRunNumber,
  deleteRunNumber,
  listRunNumberTokens,
  previewRunNumber,
  updateRunNumber,
  type RunNumberCatalogRow,
  type RunNumberReset,
  type RunNumberToken,
} from "@/lib/api/run-numbers";
import { failureText } from "@/lib/api/client";
import { messages } from "@/lib/messages";

const m = messages.runNumbers;

const RESETS: RunNumberReset[] = ["none", "yearly", "monthly", "daily"];

/** หน่วงก่อนถาม server เพื่อไม่ยิงทุกตัวอักษรที่พิมพ์. */
const PREVIEW_DEBOUNCE_MS = 400;

export interface RunNumberTarget {
  readonly title: string;
  readonly row: RunNumberCatalogRow;
  /** รูปแบบเฉพาะประเภทที่ลบแล้วกลับไปใช้ของทุกประเภทได้. */
  readonly revertable?: boolean;
}

interface FormValues {
  pattern: string;
  seq_padding: number;
  start_number: number;
  reset_period: RunNumberReset;
}

/** ตั้งรูปแบบของแถวเดียว ชนิดและประเภทมาจากแถวที่กด จึงไม่มีช่องให้พิมพ์. */
export function RunNumberForm({
  target,
  onClose,
  onDone,
}: {
  readonly target: RunNumberTarget;
  readonly onClose: () => void;
  readonly onDone: (text: string) => void;
}) {
  const { row, revertable } = target;
  const [form] = Form.useForm<FormValues>();
  const [tokens, setTokens] = useState<RunNumberToken[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** ทิ้งคำตอบเก่าที่กลับมาหลังคำตอบใหม่. */
  const previewAttempt = useRef(0);

  const values = Form.useWatch([], form);
  const pattern = values?.pattern?.trim();

  useEffect(() => {
    void listRunNumberTokens(row.docType).then((result) => {
      setTokens(result.ok ? result.data : []);
    });
  }, [row.docType]);

  useEffect(() => {
    const attempt = ++previewAttempt.current;
    const timer = setTimeout(() => {
      if (!pattern) {
        setPreview(null);
        return;
      }

      void previewRunNumber({
        doc_type: row.docType,
        scope_key: row.scopeKey,
        pattern,
        seq_padding: values?.seq_padding,
        start_number: values?.start_number,
        reset_period: values?.reset_period,
      }).then((result) => {
        if (attempt !== previewAttempt.current) return;
        setPreview(result.ok ? result.data.number : null);
      });
    }, PREVIEW_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [
    row.docType,
    row.scopeKey,
    pattern,
    values?.seq_padding,
    values?.start_number,
    values?.reset_period,
  ]);

  function insert(token: string) {
    const current = form.getFieldValue("pattern") ?? "";
    form.setFieldValue("pattern", `${current}{${token}}`);
  }

  async function submit() {
    const input = await form.validateFields();
    setSaving(true);
    setError(null);

    const format = {
      pattern: input.pattern.trim(),
      seq_padding: input.seq_padding,
      start_number: input.start_number,
      reset_period: input.reset_period,
      // แถวที่เคยปิดไว้กลับมาใช้งานเมื่อบันทึก
      active: true,
    };
    const result = row.settingId
      ? await updateRunNumber(row.settingId, format)
      : await createRunNumber({
          doc_type: row.docType,
          scope_key: row.scopeKey,
          ...format,
        });

    setSaving(false);
    if (result.ok) onDone(m.saved);
    else setError(failureText(result));
  }

  async function revert() {
    const result = await deleteRunNumber(row.settingId!);
    if (result.ok) onDone(m.reverted);
    else setError(result.message);
  }

  const common = Object.keys(m.tokenShort).flatMap(
    (code) => tokens.find((token) => token.token === code) ?? [],
  );
  const others = tokens.filter((token) => !(token.token in m.tokenShort));

  const startIssued =
    row.issuedThisPeriod && values?.reset_period === row.format?.resetPeriod;

  return (
    <Modal
      open
      title={target.title}
      okText={m.save}
      cancelText={m.cancel}
      onCancel={onClose}
      onOk={() => void submit().catch(() => undefined)}
      confirmLoading={saving}
      footer={(buttons) => (
        <div className="flex items-center gap-2">
          {revertable && row.settingId && (
            <Popconfirm
              title={m.confirmRevert(row.scopeKey)}
              okText={m.revert}
              cancelText={m.cancel}
              onConfirm={revert}
            >
              <Button type="link" className="px-0!">
                {m.revert}
              </Button>
            </Popconfirm>
          )}
          <div className="ms-auto flex gap-2">{buttons}</div>
        </div>
      )}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{
          pattern: row.format?.pattern ?? "",
          seq_padding: row.format?.seqPadding ?? 4,
          start_number: row.format?.startNumber ?? 1,
          reset_period: row.format?.resetPeriod ?? "none",
        }}
      >
        <Form.Item
          name="pattern"
          label={m.formPattern}
          className="mb-2!"
          extra={
            <span aria-live="polite" className="wrap-anywhere">
              {preview
                ? m.preview(preview)
                : pattern
                  ? m.previewFailed
                  : m.previewEmpty}
            </span>
          }
          rules={[
            { required: true, whitespace: true, message: m.formPatternRequired },
          ]}
        >
          <Input maxLength={120} autoComplete="off" />
        </Form.Item>

        <div className="mb-5 flex flex-wrap gap-1.5">
          {common.map((token) => (
            <Button
              key={token.token}
              size="small"
              title={`{${token.token}} ${token.label}`}
              onClick={() => insert(token.token)}
            >
              {m.tokenShort[token.token]}
            </Button>
          ))}
          {others.length > 0 && !showAll && (
            <Button size="small" type="text" onClick={() => setShowAll(true)}>
              {m.moreTokens}
            </Button>
          )}
          {showAll &&
            others.map((token) => (
              <Button
                key={token.token}
                size="small"
                title={token.label}
                onClick={() => insert(token.token)}
              >
                {`{${token.token}}`}
              </Button>
            ))}
        </div>

        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-3">
          <Form.Item
            name="seq_padding"
            label={m.formPadding}
            rules={[{ required: true, type: "number", min: 1, max: 12 }]}
          >
            <InputNumber min={1} max={12} className="w-full!" />
          </Form.Item>

          <Form.Item
            name="start_number"
            label={m.formStart}
            extra={startIssued ? m.formStartIssued : undefined}
            rules={[{ required: true, type: "number", min: 1 }]}
          >
            <InputNumber min={1} className="w-full!" />
          </Form.Item>

          <Form.Item
            name="reset_period"
            label={m.formReset}
            rules={[{ required: true }]}
          >
            <SearchSelect
              options={RESETS.map((value) => ({
                value,
                label: m.resets[value],
              }))}
            />
          </Form.Item>
        </div>

        {error && (
          <Alert type="error" showIcon title={error} className="mt-3!" />
        )}
      </Form>
    </Modal>
  );
}
