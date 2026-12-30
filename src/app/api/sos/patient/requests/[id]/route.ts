import { SOS_CONFIG } from "@/lib/sos/config";
import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  getPatientCookieToken,
  guardServerEnabled,
  readBoundedJson,
  sosJson,
  verifySameOrigin,
} from "@/lib/sos/httpSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const { id } = await context.params;
  const tabHandle = req.headers.get(SOS_CONFIG.tabHandleHeader) ?? "";
  const patientToken = (await getPatientCookieToken()) ?? "";

  const res = await getLocalSosStore().getPatientRequest({
    patientToken,
    tabHandle,
    requestId: id,
  });

  if (!res.ok) return sosJson({ error: res.error, code: res.code }, res.status);
  return sosJson(res.data, 200);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const { id } = await context.params;
  const parsed = await readBoundedJson<{
    action?: "escalate_urgent" | "sent_by_mistake";
    idempotencyKey?: string;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const action = parsed.body.action;
  if (action !== "escalate_urgent" && action !== "sent_by_mistake") {
    return sosJson({ error: "Unsupported patient update action.", code: "INVALID_ACTION" }, 400);
  }

  const tabHandle = req.headers.get(SOS_CONFIG.tabHandleHeader) ?? "";
  const patientToken = (await getPatientCookieToken()) ?? "";

  const res = await getLocalSosStore().updatePatientRequest({
    patientToken,
    tabHandle,
    requestId: id,
    action,
    idempotencyKey: String(parsed.body.idempotencyKey ?? ""),
  });

  if (!res.ok) return sosJson({ error: res.error, code: res.code }, res.status);
  return sosJson(res.data, 200);
}
