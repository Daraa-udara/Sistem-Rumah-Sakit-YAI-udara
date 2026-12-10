import { NextResponse } from "next/server";
import {
  generateClinicalSbarReport,
  isGeminiServerConfigured,
  runClinicalTriageAgent,
} from "@/lib/agent/clinicalPlanner";
import type { SbarRequestBody, WardSnapshot } from "@/lib/agent/protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    engine: isGeminiServerConfigured() ? "gemini-2.5-flash" : "clinical-rule-engine",
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as
      | SbarRequestBody
      | { goal?: string; snapshot?: WardSnapshot };

    if ("mode" in body && body.mode === "sbar" && body.incident) {
      const report = await generateClinicalSbarReport(body.incident);
      return NextResponse.json({ report });
    }

    const reqBody = body as { goal?: string; snapshot?: WardSnapshot };
    if (!reqBody?.snapshot || !Array.isArray(reqBody.snapshot.seats)) {
      return NextResponse.json(
        { error: "snapshot with seats[] is required" },
        { status: 400 },
      );
    }

    const goal = typeof reqBody.goal === "string" ? reqBody.goal.slice(0, 500) : "";
    const result = await runClinicalTriageAgent(goal, reqBody.snapshot);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid clinical request" },
      { status: 400 },
    );
  }
}
