import { SOS_CONFIG } from "@/lib/sos/config";
import { getLocalSosStore } from "@/lib/sos/serverStore";
import {
  attachStaffCookie,
  getStaffCookieToken,
  guardServerEnabled,
  isLoopbackHost,
  readBoundedJson,
  sosJson,
  verifySameOrigin,
} from "@/lib/sos/httpSecurity";
import type { SosStaffRole } from "@/lib/sos/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const token = await getStaffCookieToken();
  const staff = await getLocalSosStore().verifyStaffSession(token);
  if (!staff) {
    return sosJson({ authenticated: false, staff: null }, 200);
  }
  return sosJson({ authenticated: true, staff }, 200);
}

/**
 * Isolated local-development-only staff session provisioning.
 * Strictly blocked in production or non-loopback hosts. Never grants authority from client-supplied headers.
 */
export async function POST(req: Request) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const serverDemoAllowed =
    process.env.WATCHGUARD_SILENT_SOS_DEMO_STAFF_ENABLE?.trim().toLowerCase() === "true";

  if (process.env.NODE_ENV === "production" && !serverDemoAllowed) {
    return sosJson(
      { error: "Demo staff provisioning is disabled in production.", code: "DEMO_DISABLED" },
      403,
    );
  }

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  if (!serverDemoAllowed && !isLoopbackHost(req)) {
    return sosJson(
      { error: "Demo staff provisioning is restricted to loopback localhost.", code: "LOOPBACK_ONLY" },
      403,
    );
  }

  const parsed = await readBoundedJson<{ role?: SosStaffRole }>(req);
  if (!parsed.ok) return parsed.response;

  const role: SosStaffRole = parsed.body.role === "nurse" ? "nurse" : "frontdesk";
  const { rawToken, staff } = await getLocalSosStore().createLocalDemoStaffSession(role);

  const res = sosJson({ authenticated: true, staff }, 200);
  attachStaffCookie(res, rawToken);
  return res;
}

export async function DELETE(req: Request) {
  const disabled = guardServerEnabled();
  if (disabled) return disabled;

  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;

  const token = await getStaffCookieToken();
  await getLocalSosStore().clearStaffSession(token);
  const res = sosJson({ authenticated: false, staff: null }, 200);
  res.cookies.set(SOS_CONFIG.staffCookieName, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
