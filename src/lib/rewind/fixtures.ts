import type { RewindClipSample, RewindIncident } from "./types";

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds deterministic, explicitly synthetic fixtures for immediate offline discovery
 * and for the signature "Compare with phone use" side-by-side experience.
 *
 * Neither fixture ever touches ward state, KPIs, alerts, audio, audit logs, or storage.
 */
function buildA4AlertFixture(): RewindIncident {
  const samples: RewindClipSample[] = [];
  const stepMs = 100;

  for (let relMs = -30_000; relMs <= 10_000; relMs += stepMs) {
    // -30s..-7s: calm upright conscious baseline
    // -7s..-2.2s: eyes begin closing, slight forward/lateral drift
    // -2.2s..0s: eyes closed (<0.18) + rapid lateral head slump reaching 36.4° at 0s
    // 0s..+10s: sustained slump; example marker at +6.5s shows nurse arrival
    const eyeDrop = smoothstep(-6_500, -2_200, relMs);
    const slumpRamp = smoothstep(-3_200, 0, relMs);
    const postHold = smoothstep(0, 1_200, relMs);

    // Deterministic gentle blink modulation during baseline only (no Math.random!)
    const blinkCycle = relMs < -6_500 && ((relMs + 30_000) % 4_200) < 200 ? 0.09 : 0;
    const ear = Number(clamp(0.31 - eyeDrop * 0.22 - blinkCycle, 0.08, 0.34).toFixed(3));
    const headTiltDeg = Number((3.4 + slumpRamp * 33.0 + postHold * 0.4).toFixed(1));
    const signedHeadRollDeg = Number((-headTiltDeg).toFixed(1));
    const signedHeadPitchDeg = Number((3.0 + slumpRamp * 22.0).toFixed(1));

    const eyesClosedSec =
      relMs < -2_100
        ? 0
        : Number(clamp((relMs + 2_100) / 1000, 0, 12.1).toFixed(1));
    const painScore = Number((9 + slumpRamp * 35).toFixed(1));
    const triggered = relMs >= 0;

    samples.push({
      relMs,
      valid: true,
      status: triggered ? "CRITICAL_FAINT" : "SAFE",
      postureContext: triggered || slumpRamp > 0.65 ? "SLUMPED" : "NORMAL",
      ear,
      headTiltDeg,
      signedHeadRollDeg,
      signedHeadPitchDeg,
      eyesClosedSec,
      painScore,
      chestClutchDetected: false,
      phoneUseDetected: false,
      poseFidelity: "measured_signed",
    });
  }

  return {
    id: "SYNTH-A4-ALERT",
    seatId: "A4",
    seatLabel: "Seat A4",
    occupancySessionKey: "synthetic-a4-example",
    source: "SYNTHETIC_EXAMPLE",
    sourceLabel: "Synthetic Example",
    clockDomain: "synthetic_ms",
    alertStatus: "CRITICAL_FAINT",
    episodeKey: "synthetic-a4-alert-example",
    triggerTimeMs: 30_000,
    triggerWallMs: 1766910000000,
    startRelMs: -30_000,
    endRelMs: 10_000,
    completionState: "complete",
    availability: "full_pose",
    poseFidelity: "measured_signed",
    isSyntheticExample: true,
    isStepTransition: false,
    ruleSnapshot: {
      earClosedThreshold: 0.18,
      headTiltFaintDeg: 28,
      painThreshold: 62,
      activeSleepLimitSec: 5,
    },
    samples,
    markers: [
      {
        id: "synth-a4-trigger",
        relMs: 0,
        wallMs: 1766910000000,
        kind: "ALERT_TRIGGER",
        label: "Code Blue · Faint example marker",
        status: "CRITICAL_FAINT",
      },
      {
        id: "synth-a4-followup",
        relMs: 6_500,
        wallMs: 1766910006500,
        kind: "NURSE_DISPATCHED",
        label: "Example dispatch marker (synthetic)",
        status: "DISPATCHED",
      },
    ],
    hasGaps: false,
  };
}

function buildB1PhoneFixture(): RewindIncident {
  const samples: RewindClipSample[] = [];
  const stepMs = 100;

  for (let relMs = -30_000; relMs <= 10_000; relMs += stepMs) {
    // -30s..-14s: upright baseline
    // -14s..-10s: looks down to read smartphone; stays SAFE throughout!
    // 0s: reference alignment point matching A4's trigger instant (NOT an alert)
    const lookDown = smoothstep(-14_000, -10_500, relMs);
    const blinkDip = ((relMs + 30_000) % 3_800) < 180 ? 0.08 : 0;

    const ear = Number(clamp(0.30 - lookDown * 0.02 - blinkDip, 0.21, 0.32).toFixed(3));
    const headTiltDeg = Number((3.2 + lookDown * 5.9).toFixed(1));
    const signedHeadRollDeg = Number((headTiltDeg * 0.6).toFixed(1));
    const signedHeadPitchDeg = Number((3.5 + lookDown * 28.5).toFixed(1));
    const holdingPhone = lookDown > 0.35;

    samples.push({
      relMs,
      valid: true,
      status: "SAFE",
      postureContext: holdingPhone ? "LOOKING_DOWN_PHONE" : "NORMAL",
      ear,
      headTiltDeg,
      signedHeadRollDeg,
      signedHeadPitchDeg,
      eyesClosedSec: 0,
      painScore: 6,
      chestClutchDetected: false,
      phoneUseDetected: holdingPhone,
      poseFidelity: "measured_signed",
    });
  }

  return {
    id: "SYNTH-B1-PHONE",
    seatId: "B1",
    seatLabel: "Seat B1",
    occupancySessionKey: "synthetic-b1-example",
    source: "SYNTHETIC_EXAMPLE",
    sourceLabel: "Synthetic Example",
    clockDomain: "synthetic_ms",
    alertStatus: "CRITICAL_FAINT",
    isReferenceFixture: true,
    episodeKey: "synthetic-b1-phone-example",
    triggerTimeMs: 30_000,
    triggerWallMs: 1766910000000,
    startRelMs: -30_000,
    endRelMs: 10_000,
    completionState: "complete",
    availability: "full_pose",
    poseFidelity: "measured_signed",
    isSyntheticExample: true,
    isStepTransition: false,
    ruleSnapshot: {
      earClosedThreshold: 0.18,
      headTiltFaintDeg: 28,
      painThreshold: 62,
      activeSleepLimitSec: 5,
    },
    samples,
    markers: [
      {
        id: "synth-b1-ref",
        relMs: 0,
        wallMs: 1766910000000,
        kind: "REFERENCE_POINT",
        label: "Reference moment (SAFE · not an alert)",
        status: "SAFE",
      },
    ],
    hasGaps: false,
  };
}

export const SYNTHETIC_A4_ALERT_FIXTURE: RewindIncident = buildA4AlertFixture();
export const SYNTHETIC_B1_PHONE_FIXTURE: RewindIncident = buildB1PhoneFixture();

export function getSyntheticExample(id: "a4_example" | "b1_example"): RewindIncident {
  return id === "a4_example" ? SYNTHETIC_A4_ALERT_FIXTURE : SYNTHETIC_B1_PHONE_FIXTURE;
}
