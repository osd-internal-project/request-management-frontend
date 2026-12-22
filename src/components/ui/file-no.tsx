import Text from "antd/es/typography/Text";
import { messages } from "@/lib/messages";

/** เลขของไฟล์แนบ ใต้ชื่อไฟล์ กดไอคอนเพื่อคัดลอก — ไฟล์ที่ไม่มีเลขไม่แสดงอะไร. */
export function FileNo({ value }: { readonly value: string | null | undefined }) {
  if (!value) return null;

  return (
    <Text
      type="secondary"
      className="block text-xs font-normal"
      copyable={{ text: value, tooltips: messages.common.copyFileNo }}
    >
      {messages.common.fileNo(value)}
    </Text>
  );
}
