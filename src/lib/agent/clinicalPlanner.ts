import { GoogleGenAI } from "@google/genai";
import type { SbarReport } from "@/lib/types";
import type {
  ClinicalAgentResponse,
  PendingClinicalAction,
  SbarRequestBody,
  TraceStep,
  WardSnapshot,
} from "./protocol";

function getGeminiKey(): string {
  const raw =
    process.env.GEMINI_API_KEY ||
    process.env.NEXT_PUBLIC_GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    "";
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  return cleaned && !cleaned.includes("YOUR_") && cleaned.length > 12 ? cleaned : "";
}

export function isGeminiServerConfigured(): boolean {
  return Boolean(getGeminiKey());
}

export function buildDeterministicClinicalPlan(
  goal: string,
  snap: WardSnapshot,
): ClinicalAgentResponse {
  const ts = Date.now().toString(36);
  let seq = 0;
  const step = (s: Omit<TraceStep, "id">): TraceStep => ({
    ...s,
    id: `c-${ts}-${seq++}`,
  });

  const cleanGoal = goal.trim() || "Run Waiting Room Patient-Safety & Triage Audit";
  const trace: TraceStep[] = [
    step({ kind: "goal", title: cleanGoal }),
    step({
      kind: "plan",
      title: "Clinical acuity prioritization plan",
      detail:
        "1. Inspect biometric telemetry across all 8 waiting bays (EAR, Head Tilt °, Pain Grimace %, Eyes-Closed timer).\n2. Prioritize ESI-1 Code Blue (CRITICAL_FAINT) -> ESI-2 Acute Pain (PAIN_DISTRESS) -> Routine Wellness Check (SLEEPING_WARNING).\n3. Draft nurse dispatch proposals and pause at Frontdesk HITL gate before committing clinical actions.",
    }),
    step({
      kind: "tool_call",
      title: "inspect_ward_telemetry(all_seats=true)",
      tool: "inspect_ward_telemetry",
    }),
  ];

  const codeBlues = snap.seats.filter((s) => s.status === "CRITICAL_FAINT");
  const painSeats = snap.seats.filter((s) => s.status === "PAIN_DISTRESS");
  const sleepSeats = snap.seats.filter((s) => s.status === "SLEEPING_WARNING");

  trace.push(
    step({
      kind: "tool_result",
      title: `Telemetry scan: ${codeBlues.length} Code Blue · ${painSeats.length} Pain · ${sleepSeats.length} Sleeping`,
      tool: "inspect_ward_telemetry",
      data: {
        codeBlueSeats: codeBlues.map((s) => s.id),
        painSeats: painSeats.map((s) => s.id),
        sleepingSeats: sleepSeats.map((s) => s.id),
        activeNurses: snap.nurses.filter((n) => n.onShift).length,
      },
    }),
  );

  const pending: PendingClinicalAction[] = [];
  const rapidNurse =
    snap.nurses.find((n) => n.role === "rapid_response" && n.onShift) ??
    snap.nurses[0];
  const triageNurse =
    snap.nurses.find((n) => n.role === "triage_nurse" && n.onShift) ??
    snap.nurses[1] ??
    snap.nurses[0];
  const erNurse =
    snap.nurses.find((n) => n.role === "er_nurse" && n.onShift) ??
    snap.nurses[2] ??
    snap.nurses[0];

  for (const seat of codeBlues) {
    const id = `tu-cb-${seat.id}-${ts}`;
    pending.push({
      toolUseId: id,
      action: {
        tool: "draft_code_blue_dispatch",
        input: {
          seat_id: seat.id,
          nurse_id: rapidNurse?.id ?? "N1",
          doctor_bay: "Emergency Doctor Bay 1",
          urgency_note: `Suspected syncope (${seat.metrics.headTiltDeg.toFixed(1)}° tilt, EAR ${seat.metrics.ear.toFixed(2)}). Rush patient immediately to Doctor.`,
        },
      },
      title: `CODE BLUE: Rush ${seat.label} (${seat.patientCode}) to Doctor`,
      target: `${seat.label} · ${seat.zoneLabel} · Assign ${rapidNurse?.name ?? "Rapid Nurse"}`,
      evidence: `EAR ${seat.metrics.ear.toFixed(2)} (<0.18) · Head Tilt ${seat.metrics.headTiltDeg.toFixed(1)}° (≥28°) · Eyes Closed ${seat.metrics.eyesClosedSec.toFixed(1)}s`,
      reasoning:
        "Sustained ocular closure paired with lateral head collapse ≥28° meets ESI-1 syncope criteria. Immediate bedside ABC check and rapid transfer to Doctor Room is required.",
      risk: "critical",
      estimatedResponseSec: 8,
      timeSavedSec: 160,
      warnings: ["Immediate visual & pulse verification required on arrival."],
    });
    trace.push(
      step({
        kind: "hitl_request",
        title: `Awaiting Frontdesk confirmation: CODE BLUE Dispatch → ${seat.label}`,
        tool: "draft_code_blue_dispatch",
      }),
    );
  }

  for (const seat of painSeats) {
    const id = `tu-pain-${seat.id}-${ts}`;
    pending.push({
      toolUseId: id,
      action: {
        tool: "draft_pain_priority_escort",
        input: {
          seat_id: seat.id,
          nurse_id: erNurse?.id ?? "N3",
          evaluation_protocol: seat.metrics.chestClutchDetected
            ? "STAT 12-Lead ECG + Cardiac/Pain Rule-Out"
            : "ESI-2 Acute Pain Reassessment & Vitals",
        },
      },
      title: `Priority Pain Escalation → ${seat.label} (${seat.patientCode})`,
      target: `${seat.label} · ${seat.zoneLabel} · Assign ${erNurse?.name ?? "ER Nurse"}`,
      evidence: `Pain Grimace ${seat.metrics.painScore}% (≥62%) · Chest/Head Clutch: ${seat.metrics.chestClutchDetected ? "POSITIVE" : "NO"} · Tilt ${seat.metrics.headTiltDeg.toFixed(1)}°`,
      reasoning:
        seat.metrics.chestClutchDetected
          ? "High facial pain blendshape index combined with upper-chest/head clutching signals potential acute cardiopulmonary distress. Move patient ahead in Doctor queue."
          : "Sustained nociceptive facial grimace exceeds 62% threshold. Nurse bedside pain check advised.",
      risk: "high",
      estimatedResponseSec: 12,
      timeSavedSec: 145,
      warnings: seat.metrics.chestClutchDetected
        ? ["Chest clutching detected — prioritize ECG upon arrival."]
        : [],
    });
    trace.push(
      step({
        kind: "hitl_request",
        title: `Awaiting Frontdesk confirmation: Pain Triage → ${seat.label}`,
        tool: "draft_pain_priority_escort",
      }),
    );
  }

  for (const seat of sleepSeats) {
    const id = `tu-sleep-${seat.id}-${ts}`;
    pending.push({
      toolUseId: id,
      action: {
        tool: "draft_sleeping_wellness_check",
        input: {
          seat_id: seat.id,
          nurse_id: triageNurse?.id ?? "N2",
          check_note: `Gentle verbal wellness check at ${seat.label} to verify patient is simply resting/sleeping.`,
        },
      },
      title: `Wellness Check (Sleeping vs Unresponsive) → ${seat.label}`,
      target: `${seat.label} · ${seat.zoneLabel} · Assign ${triageNurse?.name ?? "Triage Nurse"}`,
      evidence: `Eyes Closed ${Math.round(seat.metrics.eyesClosedSec)}s · EAR ${seat.metrics.ear.toFixed(2)} · Upright Tilt ${seat.metrics.headTiltDeg.toFixed(1)}° (<28°)`,
      reasoning:
        "Prolonged ocular closure exceeded safety timer while posture stayed upright. Routine frontdesk wellness check excludes silent hypoglycemia or unresponsiveness.",
      risk: "routine",
      estimatedResponseSec: 18,
      timeSavedSec: 110,
      warnings: [],
    });
    trace.push(
      step({
        kind: "hitl_request",
        title: `Awaiting Frontdesk confirmation: Sleeping Check-In → ${seat.label}`,
        tool: "draft_sleeping_wellness_check",
      }),
    );
  }

  if (pending.length === 0) {
    trace.push(
      step({
        kind: "final",
        title: "All waiting room seats nominal",
        detail:
          "All monitored patients exhibit normal blink cadence (EAR ≥ 0.18), stable upright posture (< 28°), and low pain indices. Phone-Lookdown anti-false-positive guard remains active.",
      }),
    );
    return {
      status: "completed",
      engine: "clinical-rule-engine",
      trace,
      pending: [],
      summary: "All monitored patients stable; zero escalations required.",
    };
  }

  return {
    status: "awaiting_approval",
    engine: "clinical-rule-engine",
    trace,
    pending,
  };
}

export async function runClinicalTriageAgent(
  goal: string,
  snap: WardSnapshot,
): Promise<ClinicalAgentResponse> {
  const base = buildDeterministicClinicalPlan(goal, snap);
  const apiKey = getGeminiKey();
  if (!apiKey) return base;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const summaryPrompt = `You are WatchGuard Hospital AI, an ER Frontdesk Clinical Triage Copilot.
Write a crisp 2-sentence executive clinical assessment (max 48 words) for the nurse supervisor based on this waiting room snapshot.
Goal: ${goal || "Waiting Room Patient-Safety Audit"}
Seats: ${snap.seats
      .map(
        (s) =>
          `${s.id}:${s.status}(EAR=${s.metrics.ear},Tilt=${s.metrics.headTiltDeg}deg,Pain=${s.metrics.painScore}%,Closed=${s.metrics.eyesClosedSec}s)`,
      )
      .join(" | ")}
Plain text only, no markdown bullets.`;

    const resp = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: summaryPrompt,
    });
    const note = resp?.text?.trim();
    if (note) {
      base.engine = "gemini-2.5-flash";
      base.trace.splice(2, 0, {
        id: `gem-${Date.now().toString(36)}`,
        kind: "thought",
        title: "Gemini 2.5 Flash clinical synthesis",
        detail: note,
      });
    }
    return base;
  } catch {
    return base;
  }
}

export function buildFallbackSbar(incident: SbarRequestBody["incident"]): SbarReport {
  const m = incident.metrics;
  const ear = Number(m.ear ?? 0.1).toFixed(2);
  const tilt = Number(m.headTiltDeg ?? 35).toFixed(1);
  const pain = Math.round(m.painScore ?? 65);
  const closed = Math.round(m.eyesClosedSec ?? 8);
  const light = Math.round(m.luminancePct ?? 74);
  const respStr = incident.responseSec ? `${incident.responseSec}s` : "Active Dispatch";

  if (incident.status === "CRITICAL_FAINT") {
    return {
      priorityCode: "CODE BLUE • ESI LEVEL 1 (IMMEDIATE)",
      situation: `Unwitnessed postural collapse and suspected syncope detected at Seat ${incident.seatId} (${incident.zoneLabel}) for patient ${incident.patientCode}.`,
      background: `Monitored via WatchGuard 60 FPS Zero-Video Edge CV. Automatic Code Blue triggered after ≥2.0s sustained syncope slump (Frontdesk response: ${respStr}).`,
      assessment: `EAR dropped to ${ear} (<0.18 closed threshold) for ${closed}s with lateral cervical roll ${tilt}° (≥28° faint threshold), pain grimace ${pain}%, ambient luminance ${light}%.`,
      recommendation: `1) Verify ABCs & responsiveness immediately at Seat ${incident.seatId}. 2) Obtain STAT SpO2, BP, fingerstick glucose, and 12-lead ECG. 3) Rush patient directly to Emergency Doctor Bay.`,
      generatedAt: new Date().toISOString(),
      poweredBy: "Clinical Rule Engine",
    };
  }
  if (incident.status === "PAIN_DISTRESS") {
    return {
      priorityCode: "PLASMA ORANGE • ESI LEVEL 2 (EMERGENT)",
      situation: `Acute facial nociceptive distress${m.chestClutchDetected ? " with chest/head clutching" : ""} flagged at Seat ${incident.seatId} (${incident.zoneLabel}) for ${incident.patientCode}.`,
      background: `MediaPipe FaceLandmarker blendshapes + PoseLandmarker detected sustained pain expression (Frontdesk response: ${respStr}).`,
      assessment: `Facial Pain Grimace Score ${pain}% (≥62% threshold), chest/head clutch: ${m.chestClutchDetected ? "POSITIVE" : "NEGATIVE"}, EAR ${ear}, head tilt ${tilt}°, bay light ${light}%.`,
      recommendation: `1) Escort patient from Seat ${incident.seatId} to priority triage bay. 2) Perform vitals and STAT ECG if chest pain confirmed. 3) Elevate patient to ESI-2 physician evaluation.`,
      generatedAt: new Date().toISOString(),
      poweredBy: "Clinical Rule Engine",
    };
  }
  return {
    priorityCode: "LASER AMBER • WELLNESS CHECK ADVISORY",
    situation: `Extended continuous eye closure detected at Seat ${incident.seatId} (${incident.zoneLabel}) for ${incident.patientCode}.`,
    background: `Patient exceeded eyes-closed safety duration while remaining upright in waiting area (Response: ${respStr}).`,
    assessment: `EAR ${ear} (<0.18) for ${closed}s, stable upright head angle ${tilt}° (<28°), pain index ${pain}%, ambient luminance ${light}%. Likely resting/sleeping, though lethargy or syncope prodrome must be ruled out.`,
    recommendation: `1) Conduct gentle verbal/tactile check at Seat ${incident.seatId}. 2) Confirm orientation and comfort. 3) Mark Checked (Sleeping) on Frontdesk console to reset monitoring timer.`,
    generatedAt: new Date().toISOString(),
    poweredBy: "Clinical Rule Engine",
  };
}

export async function generateClinicalSbarReport(
  incident: SbarRequestBody["incident"],
): Promise<SbarReport> {
  const fallback = buildFallbackSbar(incident);
  const apiKey = getGeminiKey();
  if (!apiKey) return fallback;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const m = incident.metrics;
    const prompt = `You are a Senior ER Triage Physician writing an official SBAR Clinical Handoff Report from Waiting Room Edge-AI telemetry.
Return ONLY valid JSON (no markdown code fences):
{
  "priorityCode": "string",
  "situation": "string",
  "background": "string",
  "assessment": "string",
  "recommendation": "string"
}
Data: Seat=${incident.seatId} (${incident.zoneLabel}), Patient=${incident.patientCode}, Status=${incident.status}, Response=${incident.responseSec ?? "Active"}s, EAR=${m.ear}, HeadTilt=${m.headTiltDeg}deg, Pain=${m.painScore}%, EyesClosed=${m.eyesClosedSec}s, ChestClutch=${m.chestClutchDetected}, Light=${m.luminancePct}%.`;

    const resp = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });
    const raw = (resp?.text || "").trim().replace(/^```json\s*|```$/g, "");
    const parsed = JSON.parse(raw) as Partial<SbarReport>;
    if (parsed.situation && parsed.assessment && parsed.recommendation) {
      return {
        priorityCode: parsed.priorityCode || fallback.priorityCode,
        situation: parsed.situation,
        background: parsed.background || fallback.background,
        assessment: parsed.assessment,
        recommendation: parsed.recommendation,
        generatedAt: new Date().toISOString(),
        poweredBy: "Gemini 2.5 Flash",
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}
