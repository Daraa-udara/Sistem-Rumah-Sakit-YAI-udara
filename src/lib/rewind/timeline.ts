import { REWIND_CONFIG } from "./config";
import type {
  RewindClipSample,
  RewindEvaluatedFrame,
  RewindIncident,
  RewindPoseState,
  WhatChangedItem,
} from "./types";

const DEG2RAD = Math.PI / 180;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpOptional(
  a: number | undefined,
  b: number | undefined,
  t: number,
  decimals: number,
): number | undefined {
  if (typeof a === "number" && typeof b === "number") {
    return Number(lerp(a, b, t).toFixed(decimals));
  }
  return a;
}

/**
 * Deterministic binary search returning the index of the latest sample with `relMs <= targetRelMs`.
 * Returns -1 if all samples are after `targetRelMs`.
 */
export function findSampleBracket(
  samples: readonly RewindClipSample[],
  targetRelMs: number,
): { prevIndex: number; nextIndex: number } {
  const n = samples.length;
  if (n === 0) return { prevIndex: -1, nextIndex: -1 };
  if (targetRelMs < samples[0].relMs) return { prevIndex: -1, nextIndex: 0 };
  if (targetRelMs >= samples[n - 1].relMs) return { prevIndex: n - 1, nextIndex: -1 };

  let lo = 0;
  let hi = n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    if (samples[mid].relMs <= targetRelMs) lo = mid + 1;
    else hi = mid - 1;
  }
  const prevIndex = Math.max(0, hi);
  const nextIndex = prevIndex + 1 < n ? prevIndex + 1 : -1;
  return { prevIndex, nextIndex };
}

/**
 * Pure deterministic pose solver.
 * Zero wall-clock animation, zero random noise, zero live-store reads.
 * Same evaluated sample ALWAYS yields the exact same 3D joint angles.
 */
export function computeDeterministicPose(params: {
  reliable: boolean;
  status: RewindClipSample["status"];
  postureContext: RewindClipSample["postureContext"];
  ear?: number;
  headTiltDeg?: number;
  signedHeadRollDeg?: number;
  signedHeadPitchDeg?: number;
  chestClutchDetected?: boolean;
  phoneUseDetected?: boolean;
  poseFidelity: RewindClipSample["poseFidelity"];
}): RewindPoseState {
  const {
    reliable,
    status,
    postureContext,
    ear,
    headTiltDeg,
    signedHeadRollDeg,
    signedHeadPitchDeg,
    chestClutchDetected,
    phoneUseDetected,
    poseFidelity,
  } = params;

  if (!reliable) {
    return {
      reliable: false,
      isIllustrative: true,
      torsoRollRad: 0,
      torsoPitchRad: 0.03,
      headRollRad: 0,
      headPitchRad: 0.03,
      headYawRad: 0,
      eyesClosed: false,
      holdingPhone: false,
      clutchingChest: false,
      status,
      postureContext,
    };
  }

  const holdingPhone =
    Boolean(phoneUseDetected) ||
    (postureContext === "LOOKING_DOWN_PHONE" && status === "SAFE");
  const clutchingChest =
    Boolean(chestClutchDetected) ||
    postureContext === "CLUTCHING" ||
    status === "PAIN_DISTRESS";
  const isFaint = status === "CRITICAL_FAINT" || postureContext === "SLUMPED";
  const isSleeping = status === "SLEEPING_WARNING";
  const eyesClosed =
    isFaint ||
    isSleeping ||
    (typeof ear === "number" && ear < 0.18);

  const hasSignedRoll =
    poseFidelity === "measured_signed" && typeof signedHeadRollDeg === "number";
  const hasSignedPitch =
    poseFidelity === "measured_signed" && typeof signedHeadPitchDeg === "number";

  const clampedTiltDeg = Math.min(48, Math.max(0, headTiltDeg ?? (isFaint ? 36 : 4)));
  const effectiveRollDeg = hasSignedRoll
    ? Math.max(-48, Math.min(48, signedHeadRollDeg!))
    : isFaint || clampedTiltDeg >= 16
      ? -clampedTiltDeg
      : -clampedTiltDeg * 0.45;

  // Map cervical tilt proportionally into realistic seated slump & head roll
  const slumpFactor = Math.max(0, Math.min(1, (clampedTiltDeg - 10) / 26));
  const torsoRollRad = isFaint
    ? Math.sign(effectiveRollDeg || -1) * Math.min(0.4, 0.14 + slumpFactor * 0.25)
    : Math.sign(effectiveRollDeg || -1) * slumpFactor * 0.18;

  const torsoPitchRad = isFaint
    ? 0.24 + slumpFactor * 0.16
    : clutchingChest
      ? 0.2
      : holdingPhone
        ? 0.14
        : isSleeping
          ? 0.09
          : 0.035;

  const headRollRad = Math.max(
    -0.62,
    Math.min(0.62, effectiveRollDeg * DEG2RAD * (isFaint ? 0.92 : 0.72)),
  );

  const headPitchRad = hasSignedPitch
    ? Math.max(-0.25, Math.min(0.7, signedHeadPitchDeg! * DEG2RAD))
    : holdingPhone
      ? 0.56
      : isFaint
        ? 0.34 + slumpFactor * 0.12
        : isSleeping
          ? 0.36
          : clutchingChest
            ? 0.2
            : 0.04;

  return {
    reliable: true,
    isIllustrative: !hasSignedRoll,
    torsoRollRad: Number(torsoRollRad.toFixed(4)),
    torsoPitchRad: Number(torsoPitchRad.toFixed(4)),
    headRollRad: Number(headRollRad.toFixed(4)),
    headPitchRad: Number(headPitchRad.toFixed(4)),
    headYawRad: 0,
    eyesClosed,
    holdingPhone,
    clutchingChest,
    status,
    postureContext,
  };
}

/**
 * Evaluates a clip deterministically at any millisecond offset `playheadRelMs`.
 * - Never extrapolates beyond `[startRelMs, endRelMs]`.
 * - Never interpolates across tracking gaps or across status/alert boundaries.
 * - Never bridges `valid: false` intervals into a safe/normal observation.
 */
export function evaluateClipAt(
  clip: RewindIncident,
  playheadRelMs: number,
): RewindEvaluatedFrame {
  const clampedMs = Math.round(playheadRelMs);
  const inBounds =
    clip.samples.length > 0 &&
    clampedMs >= clip.startRelMs &&
    clampedMs <= clip.endRelMs;

  // Match closest marker within ±180ms for UI highlighting
  let activeMarker = clip.markers.find((m) => Math.abs(m.relMs - clampedMs) <= 180);
  if (!activeMarker && Math.abs(clampedMs) <= 80) {
    activeMarker = clip.markers.find((m) => m.relMs === 0);
  }

  if (!inBounds) {
    const fallbackStatus = clip.samples[0]?.status ?? clip.alertStatus;
    return {
      relMs: clampedMs,
      reliable: false,
      inBounds: false,
      status: fallbackStatus,
      postureContext: "NORMAL",
      poseFidelity: clip.poseFidelity,
      pose: computeDeterministicPose({
        reliable: false,
        status: fallbackStatus,
        postureContext: "NORMAL",
        poseFidelity: clip.poseFidelity,
      }),
      activeMarker,
    };
  }

  const { prevIndex, nextIndex } = findSampleBracket(clip.samples, clampedMs);
  const prev = prevIndex >= 0 ? clip.samples[prevIndex] : undefined;
  const next = nextIndex >= 0 ? clip.samples[nextIndex] : undefined;

  if (!prev) {
    return {
      relMs: clampedMs,
      reliable: false,
      inBounds: false,
      status: clip.alertStatus,
      postureContext: "NORMAL",
      poseFidelity: clip.poseFidelity,
      pose: computeDeterministicPose({
        reliable: false,
        status: clip.alertStatus,
        postureContext: "NORMAL",
        poseFidelity: clip.poseFidelity,
      }),
      activeMarker,
    };
  }

  // Missing-data / stale-gap checks: never smooth over or convert into SAFE
  const gapSpanMs = next ? next.relMs - prev.relMs : 0;
  const insideStaleGap =
    next !== undefined &&
    clampedMs > prev.relMs &&
    gapSpanMs > REWIND_CONFIG.staleGapThresholdMs;
  const reliable = prev.valid && !insideStaleGap;

  if (!reliable) {
    return {
      relMs: clampedMs,
      reliable: false,
      inBounds: true,
      status: prev.status,
      postureContext: prev.postureContext,
      poseFidelity: prev.poseFidelity,
      pose: computeDeterministicPose({
        reliable: false,
        status: prev.status,
        postureContext: prev.postureContext,
        poseFidelity: prev.poseFidelity,
      }),
      activeMarker,
    };
  }

  // Only linearly interpolate continuous values when both endpoints are valid,
  // share the exact same discrete status (never smooth across alert boundaries!),
  // are within interpolationMaxGapMs, and the clip is not an instant manual step change.
  const canInterpolate =
    next !== undefined &&
    next.valid &&
    !clip.isStepTransition &&
    next.status === prev.status &&
    next.postureContext === prev.postureContext &&
    gapSpanMs > 0 &&
    gapSpanMs <= REWIND_CONFIG.interpolationMaxGapMs;

  const alpha = canInterpolate
    ? Math.max(0, Math.min(1, (clampedMs - prev.relMs) / gapSpanMs))
    : 0;

  const ear = canInterpolate ? lerpOptional(prev.ear, next!.ear, alpha, 3) : prev.ear;
  const headTiltDeg = canInterpolate
    ? lerpOptional(prev.headTiltDeg, next!.headTiltDeg, alpha, 1)
    : prev.headTiltDeg;
  const signedHeadRollDeg = canInterpolate
    ? lerpOptional(prev.signedHeadRollDeg, next!.signedHeadRollDeg, alpha, 1)
    : prev.signedHeadRollDeg;
  const signedHeadPitchDeg = canInterpolate
    ? lerpOptional(prev.signedHeadPitchDeg, next!.signedHeadPitchDeg, alpha, 1)
    : prev.signedHeadPitchDeg;
  const eyesClosedSec = canInterpolate
    ? lerpOptional(prev.eyesClosedSec, next!.eyesClosedSec, alpha, 1)
    : prev.eyesClosedSec;
  const painScore = canInterpolate
    ? lerpOptional(prev.painScore, next!.painScore, alpha, 1)
    : prev.painScore;

  const pose = computeDeterministicPose({
    reliable: true,
    status: prev.status,
    postureContext: prev.postureContext,
    ear,
    headTiltDeg,
    signedHeadRollDeg,
    signedHeadPitchDeg,
    chestClutchDetected: prev.chestClutchDetected,
    phoneUseDetected: prev.phoneUseDetected,
    poseFidelity: prev.poseFidelity,
  });

  return {
    relMs: clampedMs,
    reliable: true,
    inBounds: true,
    status: prev.status,
    postureContext: prev.postureContext,
    ear,
    headTiltDeg,
    signedHeadRollDeg,
    signedHeadPitchDeg,
    eyesClosedSec,
    painScore,
    chestClutchDetected: prev.chestClutchDetected,
    phoneUseDetected: prev.phoneUseDetected,
    poseFidelity: prev.poseFidelity,
    pose,
    activeMarker,
  };
}

/**
 * Steps to the previous or next recorded sample timestamp cleanly.
 */
export function stepRecordedSample(
  clip: RewindIncident,
  currentRelMs: number,
  direction: -1 | 1,
): number {
  const samples = clip.samples;
  if (samples.length === 0) return 0;
  if (direction < 0) {
    for (let i = samples.length - 1; i >= 0; i -= 1) {
      if (samples[i].relMs < currentRelMs) return samples[i].relMs;
    }
    return samples[0].relMs;
  }
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].relMs > currentRelMs) return samples[i].relMs;
  }
  return samples[samples.length - 1].relMs;
}

/**
 * Compact "What changed?" readout derived strictly from captured observations.
 * Never invents missing measurements, never recomputes historical alerts with today's rules,
 * and never adds medical diagnoses.
 */
export function deriveWhatChanged(
  clip: RewindIncident,
  playheadRelMs: number,
): WhatChangedItem[] {
  const items: WhatChangedItem[] = [];
  const baseline = clip.samples.find((s) => s.valid && s.relMs < 0);
  const current = evaluateClipAt(clip, playheadRelMs);

  if (!current.reliable) {
    items.push({
      id: "unreliable",
      label: "Observation gap",
      detail: "No reliable observation recorded at this playhead position.",
      tone: "warning",
    });
    return items;
  }

  if (baseline && baseline.status !== current.status) {
    items.push({
      id: "status-shift",
      label: "Recorded status",
      detail: `${baseline.status.replace(/_/g, " ")} → ${current.status.replace(/_/g, " ")}`,
      tone:
        current.status === "CRITICAL_FAINT"
          ? "critical"
          : current.status === "PAIN_DISTRESS" || current.status === "SLEEPING_WARNING"
            ? "warning"
            : "safe",
    });
  } else if (clip.isReferenceFixture && current.phoneUseDetected) {
    items.push({
      id: "phone-guard",
      label: "Phone posture observed",
      detail: "Downward gaze recorded with status remaining SAFE (not an alert).",
      tone: "safe",
    });
  }

  if (typeof baseline?.headTiltDeg === "number" && typeof current.headTiltDeg === "number") {
    const delta = current.headTiltDeg - baseline.headTiltDeg;
    if (Math.abs(delta) >= 2) {
      items.push({
        id: "tilt-change",
        label: "Head tilt",
        detail: `${baseline.headTiltDeg.toFixed(1)}° → ${current.headTiltDeg.toFixed(1)}° (${delta >= 0 ? "+" : ""}${delta.toFixed(1)}°)`,
        tone: current.headTiltDeg >= (clip.ruleSnapshot?.headTiltFaintDeg ?? 28) ? "critical" : "neutral",
      });
    }
  }

  if (typeof baseline?.ear === "number" && typeof current.ear === "number") {
    const delta = current.ear - baseline.ear;
    if (Math.abs(delta) >= 0.03) {
      items.push({
        id: "ear-change",
        label: "Eye aspect ratio",
        detail: `${baseline.ear.toFixed(2)} → ${current.ear.toFixed(2)}`,
        tone: current.ear < (clip.ruleSnapshot?.earClosedThreshold ?? 0.18) ? "warning" : "safe",
      });
    }
  }

  if (typeof current.eyesClosedSec === "number" && current.eyesClosedSec >= 0.5) {
    items.push({
      id: "eyes-closed",
      label: "Continuous eye closure",
      detail: `${current.eyesClosedSec.toFixed(1)}s recorded at playhead`,
      tone: current.eyesClosedSec >= 2 ? "warning" : "neutral",
    });
  }

  if (typeof baseline?.painScore === "number" && typeof current.painScore === "number") {
    const delta = current.painScore - baseline.painScore;
    if (Math.abs(delta) >= 12) {
      items.push({
        id: "pain-change",
        label: "Pain grimace index",
        detail: `${Math.round(baseline.painScore)}% → ${Math.round(current.painScore)}%`,
        tone: current.painScore >= (clip.ruleSnapshot?.painThreshold ?? 62) ? "warning" : "neutral",
      });
    }
  }

  if (current.chestClutchDetected) {
    items.push({
      id: "clutch",
      label: "Upper-body clutch indicator",
      detail: "Clutching flag recorded in telemetry",
      tone: "warning",
    });
  }

  if (clip.ruleSnapshot) {
    items.push({
      id: "rule-snapshot",
      label: "Thresholds captured at trigger",
      detail: `EAR < ${clip.ruleSnapshot.earClosedThreshold.toFixed(2)} · Tilt ≥ ${clip.ruleSnapshot.headTiltFaintDeg}° · Pain ≥ ${clip.ruleSnapshot.painThreshold}%`,
      tone: "neutral",
    });
  }

  if (clip.isStepTransition) {
    items.push({
      id: "step-note",
      label: "Simulation step change",
      detail: "Recorded from an instant manual simulation trigger.",
      tone: "neutral",
    });
  }

  return items;
}

export function formatRelativeTime(relMs: number): string {
  const sec = relMs / 1000;
  if (Math.abs(sec) < 0.05) return "0.0 s";
  const sign = sec > 0 ? "+" : "−";
  return `${sign}${Math.abs(sec).toFixed(1)} s`;
}
