import { SOS_CONFIG, type SosCategoryCode } from "@/lib/sos/config";
import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  attachPatientCookie,
  getPatientCookieToken,
  guardServerEnabled,
  readBoundedJson,
  sosJson,
  verifySameOrigin,
} from "@/lib/sos/httpSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recovers the active open request for this exact (patientSession, tabHandle, locationTag). */
export async function GET(req: Request) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const url = new URL(req.url);
  const locationTag = url.searchParams.get("locationTag") ?? "";
  const idempotencyKey = url.searchParams.get("idempotencyKey");
  const tabHandle = req.headers.get(SOS_CONFIG.tabHandleHeader) ?? "";
  const patientToken = (await getPatientCookieToken()) ?? "";

  const res = await getLocalSosStore().reconcileOwnActiveRequest({
    patientToken,
    tabHandle,
    locationTag,
    idempotencyKey,
  });

  if (!res.ok) return sosJson({ error: res.error, code: res.code }, res.status);
  return sosJson(res.data, 200);
}

/** Submits a deliberate patient help request (never triggered by GET/prefetch/scan). */
export async function POST(req: Request) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const parsed = await readBoundedJson<{
    locationTag?: string;
    category?: SosCategoryCode;
    idempotencyKey?: string;
  }>(req);
  if (!parsed.ok) return parsed.response;

  const tabHandle = req.headers.get(SOS_CONFIG.tabHandleHeader) ?? "";
  const store = getLocalSosStore();
  const existingToken = await getPatientCookieToken();
  const session = await store.ensurePatientSession(existingToken);

  const result = await store.submitPatientRequest({
    patientToken: session.rawToken,
    tabHandle,
    locationTag: String(parsed.body.locationTag ?? ""),
    category: parsed.body.category as SosCategoryCode,
    idempotencyKey: String(parsed.body.idempotencyKey ?? ""),
  });

  const res = result.ok
    ? sosJson(result.data, result.status)
    : sosJson({ error: result.error, code: result.code }, result.status);

  if (session.isNew || !existingToken) {
    attachPatientCookie(res, session.rawToken);
  }
  return res;
}
