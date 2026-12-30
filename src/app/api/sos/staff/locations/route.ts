import type { SosSeatId } from "@/lib/sos/config";
import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  guardServerEnabled,
  readBoundedJson,
  requireAuthorizedSosStaff,
  sosJson,
  verifySameOrigin,
} from "@/lib/sos/httpSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const auth = await requireAuthorizedSosStaff();
  if (!auth.ok) return auth.response;

  const locations = await getLocalSosStore().listLocations();
  return sosJson({ locations, staff: auth.staff }, 200);
}

/** Restricted staff action: enable/disable or rotate an opaque seat tag. */
export async function POST(req: Request) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthorizedSosStaff("frontdesk");
  if (!auth.ok) return auth.response;

  const parsed = await readBoundedJson<{
    seatId?: SosSeatId;
    operation?: "set_enabled" | "rotate";
    enabled?: boolean;
  }>(req);
  if (!parsed.ok) return parsed.response;

  if (parsed.body.operation !== "set_enabled" && parsed.body.operation !== "rotate") {
    return sosJson({ error: "Unsupported location operation.", code: "INVALID_OPERATION" }, 400);
  }

  const res = await getLocalSosStore().manageLocation({
    seatId: parsed.body.seatId as SosSeatId,
    operation: parsed.body.operation,
    enabled: parsed.body.enabled,
  });

  if (!res.ok) return sosJson({ error: res.error, code: res.code }, res.status);
  return sosJson({ location: res.data }, 200);
}
