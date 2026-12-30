import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  guardServerEnabled,
  isLoopbackHost,
  requireAuthorizedSosStaff,
  sosJson,
  verifySameOrigin,
} from "@/lib/sos/httpSecurity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Demo-only reset of synthetic SOS requests (never touches ward telemetry or QR tags). */
export async function POST(req: Request) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  if (process.env.NODE_ENV === "production" || !isLoopbackHost(req)) {
    return sosJson({ error: "Demo reset is restricted to local development.", code: "DEMO_ONLY" }, 403);
  }

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const auth = await requireAuthorizedSosStaff();
  if (!auth.ok) return auth.response;

  await getLocalSosStore().resetDemoRequests();
  return sosJson({ reset: true }, 200);
}
