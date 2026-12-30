/**
 * WatchGuard Shared Observation Adapter (M3)
 *
 * Enforces the single-pipeline observation contract:
 *  - Consumes ONLY derived scalars & freshness flags from an existing camera/detector run.
 *  - NEVER retains raw video frames, images, face meshes, landmarks, or patient identity.
 *  - Fans out safely to enabled consumers (Guardian Vision, WatchGuard Rewind, WatchGuard Oracle)
 *    with per-consumer error isolation so one consumer failing never interrupts monitoring.
 */

import { getRuntimeSuiteFlags } from "./featureRegistry";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import type { GuardianSourceKind } from "@/lib/guardian/signalTypes";
import type { OracleGestureZone, OracleSourceKind } from "@/lib/oracle/types";
import type { PostureContext, SeatStatus } from "@/lib/types";

export interface SharedObservationSample {
  seatId: string;
  generationId: number;
  sourceKind: GuardianSourceKind;
  nowMs: number;
  wallMs?: number;
  frameId: number;
  mediaTimeSec?: number;
  isNewFrame: boolean;
  faceRan: boolean;
  faceValid: boolean;
  poseRan: boolean;
  poseValid: boolean;
  blendshapesAvailable: boolean;
  luminancePct?: number | null;
  luminanceFresh: boolean;
  ear?: number;
  headTiltDeg?: number;
  painScore?: number;
  eyesClosedSec?: number;
  isEyesClosed?: boolean;
  isPhoneLookdownSafe?: boolean;
  chestClutchDetected?: boolean;
  slumpDetected?: boolean;
  activeClutchWrists?: readonly OracleGestureZone[];
  acceptedStatus?: SeatStatus;
  postureContext?: PostureContext;
  correlatedEventId?: string;
  /** True when the seat is under a manual/dispatch override (Guardian still observes transport; Oracle/Rewind respect rejection). */
  overridden?: boolean;
}

export interface ObservationFanoutResult {
  guardianNotified: boolean;
  oracleNotified: boolean;
  rewindNotified: boolean;
  errors: string[];
}

function mapToOracleSource(kind: GuardianSourceKind): OracleSourceKind {
  switch (kind) {
    case "webcam":
    case "screen_share":
    case "demo_clip":
    case "uploaded_file":
    case "synthetic_fallback":
    case "simulation":
    case "remote_telemetry":
      return kind;
    default:
      return "unassigned";
  }
}

/**
 * Single fan-out entry point for an observation tick from the existing camera/analyzer pipeline
 * or deterministic test harness. Never mutates clinical ward state.
 */
export function publishSharedObservation(
  sample: SharedObservationSample,
): ObservationFanoutResult {
  const flags = getRuntimeSuiteFlags();
  const wallMs = sample.wallMs ?? Date.now();
  const res: ObservationFanoutResult = {
    guardianNotified: false,
    oracleNotified: false,
    rewindNotified: false,
    errors: [],
  };

  // 1. Guardian Vision (observes transport/signal freshness even during clinical overrides)
  if (flags.guardian) {
    try {
      const gs = useGuardianStore.getState();
      if (sample.isNewFrame) {
        gs.onVideoFrame({
          seatId: sample.seatId,
          generationId: sample.generationId,
          nowMs: sample.nowMs,
          wallMs,
          mediaTimeSec: sample.mediaTimeSec,
          viaRvfc: true,
        });
      }
      if (sample.faceRan) {
        gs.onFaceResult({
          seatId: sample.seatId,
          generationId: sample.generationId,
          nowMs: sample.nowMs,
          wallMs,
          ran: true,
          found: sample.faceValid,
        });
      }
      if (sample.poseRan) {
        gs.onPoseResult({
          seatId: sample.seatId,
          generationId: sample.generationId,
          nowMs: sample.nowMs,
          wallMs,
          ran: true,
          shouldersFound: sample.poseValid,
        });
      }
      if (typeof sample.luminancePct === "number" && Number.isFinite(sample.luminancePct)) {
        gs.onLuminanceSample({
          seatId: sample.seatId,
          generationId: sample.generationId,
          nowMs: sample.nowMs,
          wallMs,
          luminancePct: sample.luminancePct,
          isFreshSample: sample.luminanceFresh,
        });
      }
      res.guardianNotified = true;
    } catch (err) {
      res.errors.push(`guardian:${err instanceof Error ? err.message : "err"}`);
    }
  }

  // 2. WatchGuard Oracle (respects channel validity and clinical overrides)
  if (flags.oracle && !sample.overridden) {
    try {
      useOracleStore.getState().ingestLiveObservation({
        seatId: sample.seatId,
        generationId: sample.generationId,
        timeMs: sample.nowMs,
        wallMs,
        frameId: sample.frameId,
        faceRan: sample.faceRan,
        faceDetected: sample.faceValid,
        hasFaceBlendshapes: sample.blendshapesAvailable,
        facialIndex: sample.faceValid && sample.blendshapesAvailable ? sample.painScore ?? null : null,
        hasValidEyeLandmarks: sample.faceValid,
        headRollDeg: sample.poseValid ? sample.headTiltDeg ?? null : null,
        isEyesClosed: sample.faceValid ? sample.isEyesClosed ?? null : null,
        isPhoneLookdownGuard: sample.isPhoneLookdownSafe ?? null,
        poseRan: sample.poseRan,
        poseDetected: sample.poseValid,
        severeBodySlump: sample.poseValid ? sample.slumpDetected ?? null : null,
        gestureDetected: sample.poseValid ? sample.chestClutchDetected ?? null : null,
        gestureZones: sample.poseValid ? sample.activeClutchWrists ?? [] : [],
        luminanceFresh: sample.luminanceFresh,
        luminancePct: sample.luminanceFresh ? sample.luminancePct ?? null : null,
      });
      res.oracleNotified = true;
    } catch (err) {
      res.errors.push(`oracle:${err instanceof Error ? err.message : "err"}`);
    }
  }

  // 3. WatchGuard Rewind (captures minimal derived pose/scalar telemetry on accepted bound feed)
  if (flags.rewind && !sample.overridden && sample.isNewFrame) {
    try {
      const detected = sample.faceValid || sample.poseValid;
      useRewindStore.getState().recordObservation({
        seatId: sample.seatId,
        seatLabel: `Seat ${sample.seatId}`,
        source: sample.sourceKind === "demo_clip" ? "DEMO_CCTV" : "LIVE_CAM",
        clockDomain: "monotonic_ms",
        timeMs: sample.nowMs,
        wallMs,
        valid: detected,
        status: sample.acceptedStatus ?? "SAFE",
        postureContext: sample.postureContext ?? "NORMAL",
        ear: sample.faceValid ? sample.ear : undefined,
        headTiltDeg: sample.poseValid ? sample.headTiltDeg : undefined,
        eyesClosedSec: sample.faceValid ? sample.eyesClosedSec : undefined,
        painScore: sample.faceValid && sample.blendshapesAvailable ? sample.painScore : undefined,
        chestClutchDetected: sample.poseValid ? sample.chestClutchDetected : undefined,
        phoneUseDetected: Boolean(sample.isPhoneLookdownSafe),
        poseFidelity: detected ? "derived_unsigned" : "event_only",
        correlatedEventId: sample.correlatedEventId,
      });
      res.rewindNotified = true;
    } catch (err) {
      res.errors.push(`rewind:${err instanceof Error ? err.message : "err"}`);
    }
  }

  return res;
}
