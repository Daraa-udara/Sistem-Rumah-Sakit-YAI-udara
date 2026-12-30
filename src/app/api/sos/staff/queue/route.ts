import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  guardServerEnabled,
  requireAuthorizedSosStaff,
  sosJson,
} from "@/lib/sos/httpSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const auth = await requireAuthorizedSosStaff();
  if (!auth.ok) return auth.response;

  const queue = await getLocalSosStore().getStaffQueue(auth.staff);
  return sosJson(queue, 200);
}
