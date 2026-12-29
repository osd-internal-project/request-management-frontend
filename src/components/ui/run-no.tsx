import Text from "antd/es/typography/Text";
import { messages } from "@/lib/messages";

/** เลขรันของเอกสาร — มีคำกำกับเสมอ เพราะหลายเอกสารมีเลขของตัวเองวางอยู่ข้างกัน. */
export function RunNo({ value }: { readonly value: string | null | undefined }) {
  if (!value) return null;

  return (
    <Text type="secondary" className="block text-xs font-normal">
      {messages.common.runNo(value)}
    </Text>
  );
}
