import { NextResponse } from "next/server";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SESSION_COOKIE = "aegismed_session";

export interface ClinicianSession {
  sub: string;
  email: string;
  name: string;
  picture?: string;
  mode: "firebase" | "demo";
}

function decodeCookie(raw: string | undefined): ClinicianSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as ClinicianSession;
    if (parsed?.sub && parsed?.email && parsed?.name) return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function GET() {
  const jar = await cookies();
  const user = decodeCookie(jar.get(SESSION_COOKIE)?.value);
  return NextResponse.json(
    { authenticated: Boolean(user), user },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: "firebase" | "demo";
      user?: { sub?: string; email?: string; name?: string; picture?: string };
    };

    const user: ClinicianSession =
      body.mode === "demo"
        ? {
            sub: "demo-frontdesk-lead",
            email: "triage.lead@aegismed.hospital",
            name: "Dr. Ardi Pratama (Demo)",
            mode: "demo",
          }
        : {
            sub: body.user?.sub || `fb-${Date.now()}`,
            email: body.user?.email || "clinician@aegismed.hospital",
            name: body.user?.name || "Frontdesk Clinician",
            picture: body.user?.picture,
            mode: "firebase",
          };

    const encoded = Buffer.from(JSON.stringify(user), "utf8").toString("base64url");
    const res = NextResponse.json({ authenticated: true, user });
    res.cookies.set(SESSION_COOKIE, encoded, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid session payload" }, { status: 400 });
  }
}
