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

/** ชื่อไฟล์คู่กับเลข — ในหน้าต่างยืนยันก่อนลบ. */
export function FileLabel({
  name,
  value,
}: {
  readonly name: string;
  readonly value: string | null | undefined;
}) {
  return (
    <>
      <span className="break-all">{name}</span>
      <FileNo value={value} />
    </>
  );
}
