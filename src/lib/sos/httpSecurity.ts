import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isSilentSosServerEnabled, SOS_CONFIG } from "./config";
import { getLocalSosStore } from "./serverStore";
import type { SosStaffIdentity } from "./types";

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
} as const;

export function sosJson<T>(body: T, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

export function guardServerEnabled(): NextResponse | null {
  if (!isSilentSosServerEnabled()) {
    return sosJson(
      { error: "Silent SOS service is disabled in this environment.", code: "FEATURE_DISABLED" },
      404,
    );
  }
  return null;
}

/**
 * Same-origin CSRF check for cookie-backed mutating requests.
 * Rejects cross-origin browser requests while permitting same-origin requests and server-side tests.
 */
export function verifySameOrigin(req: Request): NextResponse | null {
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");

  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return sosJson({ error: "Cross-site requests are not permitted.", code: "CSRF_BLOCKED" }, 403);
  }

  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host !== host) {
        return sosJson({ error: "Origin mismatch.", code: "CSRF_BLOCKED" }, 403);
      }
    } catch {
      return sosJson({ error: "Malformed Origin header.", code: "CSRF_BLOCKED" }, 403);
    }
  }
  return null;
}

/** Verifies the request host is loopback for local-demo-only staff session provisioning. */
export function isLoopbackHost(req: Request): boolean {
  const host = (req.headers.get("host") || "").toLowerCase().split(":")[0];
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

export async function readBoundedJson<T>(req: Request): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  try {
    const raw = await req.text();
    if (raw.length > SOS_CONFIG.maxBodyBytes) {
      return {
        ok: false,
        response: sosJson({ error: "Request payload too large.", code: "PAYLOAD_TOO_LARGE" }, 413),
      };
    }
    const parsed = raw ? (JSON.parse(raw) as T) : ({} as T);
    return { ok: true, body: parsed };
  } catch {
    return {
      ok: false,
      response: sosJson({ error: "Invalid JSON request body.", code: "INVALID_JSON" }, 400),
    };
  }
}

export async function getPatientCookieToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SOS_CONFIG.patientCookieName)?.value ?? null;
}

export async function getStaffCookieToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(SOS_CONFIG.staffCookieName)?.value ?? null;
}

export function attachPatientCookie(res: NextResponse, rawToken: string): void {
  res.cookies.set(SOS_CONFIG.patientCookieName, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SOS_CONFIG.patientSessionTtlMs / 1000),
  });
}

export function attachStaffCookie(res: NextResponse, rawToken: string): void {
  res.cookies.set(SOS_CONFIG.staffCookieName, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SOS_CONFIG.staffSessionTtlMs / 1000),
  });
}

export async function requireAuthorizedSosStaff(
  requiredRole?: "frontdesk" | "nurse",
): Promise<{ ok: true; staff: SosStaffIdentity } | { ok: false; response: NextResponse }> {
  const token = await getStaffCookieToken();
  const staff = await getLocalSosStore().verifyStaffSession(token);
  if (!staff) {
    return {
      ok: false,
      response: sosJson(
        { error: "Staff authorization required for Silent SOS.", code: "STAFF_UNAUTHORIZED" },
        401,
      ),
    };
  }
  if (requiredRole && staff.role !== requiredRole) {
    return {
      ok: false,
      response: sosJson(
        { error: `Action requires ${requiredRole} authorization.`, code: "STAFF_FORBIDDEN" },
        403,
      ),
    };
  }
  return { ok: true, staff };
}
