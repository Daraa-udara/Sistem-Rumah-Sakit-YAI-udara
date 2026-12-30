import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  attachPatientCookie,
  getPatientCookieToken,
  guardServerEnabled,
  sosJson,
} from "@/lib/sos/httpSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ tag: string }> },
) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const { tag } = await context.params;
  const store = getLocalSosStore();
  const resolved = await store.resolvePublicLocation(tag);

  if (!resolved.ok || !resolved.data) {
    return sosJson(
      { error: resolved.error ?? "Location not found.", code: resolved.code ?? "LOCATION_NOT_FOUND" },
      resolved.status,
    );
  }

  // Establish private server-managed patient session BEFORE sending (separate from clinician auth!)
  const existingToken = await getPatientCookieToken();
  const session = await store.ensurePatientSession(existingToken);

  const res = sosJson({ location: resolved.data }, 200);
  if (session.isNew || !existingToken) {
    attachPatientCookie(res, session.rawToken);
  }
  return res;
}
