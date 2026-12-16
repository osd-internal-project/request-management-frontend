import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

/**
 * LINE ของฉัน moved into โปรไฟล์ของฉัน (16 Dec 2026). The old address stays so
 * a saved link, or a LINE Login callback started before the move, still lands
 * on the result it was carrying.
 */
export default async function MyLineRedirect({
  searchParams,
}: {
  searchParams: Promise<{ line?: string }>;
}) {
  const { line } = await searchParams;
  redirect(
    line
      ? `${ROUTES.myProfile}?line=${encodeURIComponent(line)}`
      : ROUTES.myProfile,
  );
}
