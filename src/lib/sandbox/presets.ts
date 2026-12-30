import { SURGE_PRESETS } from "@/lib/simulation";
import { SANDBOX_CONFIG, SANDBOX_SEAT_ORDER, type SandboxCameraId, type SandboxPlanId } from "./config";
import { createOriginalLayout } from "./layout";
import type {
  SandboxCameraConfig,
  SandboxIncidentKind,
  SandboxIncidentSpec,
  SandboxParticipantSpec,
  SandboxPlanConfig,
  SandboxWorkload,
} from "./types";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDefaultCameras(): Record<SandboxCameraId, SandboxCameraConfig> {
  return {
    V1: { id: "V1", enabled: true },
    V2: { id: "V2", enabled: true },
    V3: { id: "V3", enabled: true },
    V4: { id: "V4", enabled: true },
  };
}

/**
 * Section 8 — Reproducible Fixed-Schedule "30-Patient Rush" Workload (`rush-30-v1`).
 *
 * - Horizon: 1,800 s (30 min)
 * - P001–P030 arrive at t = 0 in ascending order (8 seated A1..B4, 22 in intake queue)
 * - Routine stay: 300 s
 * - E001: P001 (A1), Pain, onset 50 s
 * - E002: P004 (A4), Code Blue, onset 60 s
 * - E003: P006 (B2), Code Blue, onset 60 s
 * - Zero random variation or outages
 */
export function createThirtyPatientRushWorkload(): SandboxWorkload {
  const participants: SandboxParticipantSpec[] = Array.from({ length: 30 }, (_, idx) => ({
    id: `P${String(idx + 1).padStart(3, "0")}`,
    arrivalSec: 0,
    routineStaySec: 300,
  }));

  const incidents: SandboxIncidentSpec[] = [
    { id: "E001", participantId: "P001", kind: "pain", onsetSec: 50, expectedInitialSeat: "A1" },
    { id: "E002", participantId: "P004", kind: "code_blue", onsetSec: 60, expectedInitialSeat: "A4" },
    { id: "E003", participantId: "P006", kind: "code_blue", onsetSec: 60, expectedInitialSeat: "B2" },
  ];

  return {
    id: "rush-30-v1",
    name: "30-Patient Rush (Fixed Schedule)",
    isFixedFixture: true,
    fixtureVersion: "rush-30-v1",
    seed: 20261229,
    arrivalPattern: "burst",
    participants,
    incidents,
    assumptions: {
      horizonSec: SANDBOX_CONFIG.defaultHorizonSec,
      travelSpeedUnitsPerSec: SANDBOX_CONFIG.defaultTravelSpeedUnitsPerSec,
      onSceneSec: { ...SANDBOX_CONFIG.defaultOnSceneSec },
      bayServiceSec: SANDBOX_CONFIG.defaultBayServiceSec,
      codeBlueTargetSec: SANDBOX_CONFIG.defaultCodeBlueTargetSec,
    },
  };
}

export function createRushPlans(): {
  planA: SandboxPlanConfig;
  planB: SandboxPlanConfig;
  planC: SandboxPlanConfig;
} {
  const base = {
    observationMode: "assisted" as const,
    assistedNoticeSec: 3,
    manualNoticeSec: 150,
    assignmentPolicy: "severity_first" as const,
    cameras: createDefaultCameras(),
    outages: [],
    layout: createOriginalLayout(),
  };

  return {
    planA: {
      ...base,
      id: "A",
      name: "Plan A · 2 nurses, 1 bay",
      nurses: 2,
      doctorBays: 1,
      cameras: createDefaultCameras(),
      layout: createOriginalLayout(),
    },
    planB: {
      ...base,
      id: "B",
      name: "Plan B · 3 nurses, 1 bay",
      nurses: 3,
      doctorBays: 1,
      cameras: createDefaultCameras(),
      layout: createOriginalLayout(),
    },
    planC: {
      ...base,
      id: "C",
      name: "Plan C · 3 nurses, 2 bays",
      nurses: 3,
      doctorBays: 2,
      cameras: createDefaultCameras(),
      layout: createOriginalLayout(),
    },
  };
}

/**
 * Generates a deterministic, immutable shared workload from an integer seed and wave preset.
 * All external arrivals, stays, and incidents are drawn BEFORE any plan runs so Plans A/B/C
 * ALWAYS face the exact same synthetic demand.
 */
export function generateSeededWorkload(opts: {
  preset: "outpatient" | "er_surge" | "night_shift";
  seed: number;
  participantCount?: number;
  arrivalPattern?: "burst" | "staggered";
  horizonSec?: number;
}): SandboxWorkload {
  const rng = mulberry32(opts.seed);
  const presetInfo = SURGE_PRESETS[opts.preset];
  const horizonSec = Math.max(
    SANDBOX_CONFIG.minHorizonSec,
    Math.min(SANDBOX_CONFIG.maxHorizonSec, Math.round(opts.horizonSec ?? 1800)),
  );
  const count = Math.max(
    4,
    Math.min(
      SANDBOX_CONFIG.maxParticipants,
      Math.round(opts.participantCount ?? (opts.preset === "er_surge" ? 28 : opts.preset === "night_shift" ? 16 : 22)),
    ),
  );
  const pattern = opts.arrivalPattern ?? "staggered";
  const routineStaySec = 360;

  const participants: SandboxParticipantSpec[] = [];
  for (let i = 0; i < count; i++) {
    const id = `P${String(i + 1).padStart(3, "0")}`;
    const arrivalSec =
      pattern === "burst"
        ? 0
        : i < 8
          ? Math.floor(i * 6)
          : Math.min(horizonSec - 240, Math.floor(45 + ((i - 8) / Math.max(1, count - 8)) * (horizonSec - 360) + rng() * 25));
    participants.push({
      id,
      arrivalSec: Math.max(0, arrivalSec),
      routineStaySec,
    });
  }
  participants.sort((a, b) => a.arrivalSec - b.arrivalSec || a.id.localeCompare(b.id));

  const incidentTargetCount =
    opts.preset === "er_surge" ? 6 : opts.preset === "night_shift" ? 4 : 5;
  const incidents: SandboxIncidentSpec[] = [];
  const chosenParticipants = new Set<string>();

  for (let k = 0; k < Math.min(incidentTargetCount, participants.length); k++) {
    // Pick participants distributed across early/mid shift whose onset falls safely inside their routine stay
    const pIdx = Math.min(participants.length - 1, Math.floor((k * participants.length) / incidentTargetCount));
    const p = participants[pIdx];
    if (!p || chosenParticipants.has(p.id)) continue;
    chosenParticipants.add(p.id);
    const onsetOffset = 40 + Math.floor(rng() * 140);
    const onsetSec = Math.min(horizonSec - 120, p.arrivalSec + onsetOffset);
    const roll = rng();
    const kind: SandboxIncidentKind =
      k === 1 || roll < 0.34 ? "code_blue" : roll < 0.72 ? "pain" : "sleep";
    incidents.push({
      id: `E${String(incidents.length + 1).padStart(3, "0")}`,
      participantId: p.id,
      kind,
      onsetSec: Math.max(p.arrivalSec + 5, onsetSec),
      expectedInitialSeat: pIdx < 8 ? SANDBOX_SEAT_ORDER[pIdx] : undefined,
    });
  }
  incidents.sort((a, b) => a.onsetSec - b.onsetSec || a.id.localeCompare(b.id));

  return {
    id: `${opts.preset}-${opts.seed}`,
    name:
      opts.preset === "er_surge"
        ? "ER Waiting Surge"
        : opts.preset === "night_shift"
          ? "Night Shift Low-Staff"
          : "Outpatient Peak",
    isFixedFixture: false,
    seed: opts.seed,
    arrivalPattern: pattern,
    participants,
    incidents,
    assumptions: {
      horizonSec,
      travelSpeedUnitsPerSec: SANDBOX_CONFIG.defaultTravelSpeedUnitsPerSec,
      onSceneSec: { ...SANDBOX_CONFIG.defaultOnSceneSec },
      bayServiceSec: SANDBOX_CONFIG.defaultBayServiceSec,
      codeBlueTargetSec: presetInfo.codeBlueSlaSec,
    },
  };
}

export function createPresetPlanPair(preset: "outpatient" | "er_surge" | "night_shift"): {
  planA: SandboxPlanConfig;
  planB: SandboxPlanConfig;
} {
  const p = SURGE_PRESETS[preset];
  const planA: SandboxPlanConfig = {
    id: "A",
    name: `Plan A · Baseline (${p.nurses}n, ${p.doctors}b)`,
    nurses: p.nurses,
    doctorBays: p.doctors,
    observationMode: "manual",
    assistedNoticeSec: p.aiNoticeSec,
    manualNoticeSec: p.manualNoticeSec,
    assignmentPolicy: "fifo",
    cameras: createDefaultCameras(),
    outages: [],
    layout: createOriginalLayout(),
  };
  const planB: SandboxPlanConfig = {
    id: "B",
    name: `Plan B · Assisted (${p.nurses}n, ${p.doctors}b)`,
    nurses: p.nurses,
    doctorBays: p.doctors,
    observationMode: "assisted",
    assistedNoticeSec: p.aiNoticeSec,
    manualNoticeSec: p.manualNoticeSec,
    assignmentPolicy: "severity_first",
    cameras: createDefaultCameras(),
    outages: [],
    layout: createOriginalLayout(),
  };
  return { planA, planB };
}

export function clonePlanWithId(plan: SandboxPlanConfig, nextId: SandboxPlanId, nextName?: string): SandboxPlanConfig {
  return {
    ...plan,
    id: nextId,
    name: nextName ?? `Plan ${nextId} (copy of ${plan.id})`,
    cameras: {
      V1: { ...plan.cameras.V1 },
      V2: { ...plan.cameras.V2 },
      V3: { ...plan.cameras.V3 },
      V4: { ...plan.cameras.V4 },
    },
    outages: plan.outages.map((o) => ({ ...o })),
    layout: { ...plan.layout },
  };
}
