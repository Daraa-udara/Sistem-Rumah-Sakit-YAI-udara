import type { SosCloseReason } from "@/lib/sos/config";
import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  guardServerEnabled,
  readBoundedJson,
  requireAuthorizedSosStaff,
  sosJson,
  verifySameOrigin,
} from "@/lib/sos/httpSecurity";
import type { SosStaffActionType } from "@/lib/sos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthorizedSosStaff();
  if (!auth.ok) return auth.response;

  const parsed = await readBoundedJson<{
    action?: SosStaffActionType;
    expectedVersion?: number;
    closeReason?: SosCloseReason;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const { id } = await context.params;
  if (typeof parsed.body.expectedVersion !== "number" || !Number.isInteger(parsed.body.expectedVersion)) {
    return sosJson({ error: "expectedVersion integer is required.", code: "VERSION_REQUIRED" }, 400);
  }

  const res = await getLocalSosStore().applyStaffAction({
    staff: auth.staff,
    requestId: id,
    action: parsed.body.action as SosStaffActionType,
    expectedVersion: parsed.body.expectedVersion,
    closeReason: parsed.body.closeReason,
  });

  if (!res.ok) {
    return sosJson({ error: res.error, code: res.code, ...(res.data ?? {}) }, res.status);
  }
  return sosJson(res.data, res.status);
}
