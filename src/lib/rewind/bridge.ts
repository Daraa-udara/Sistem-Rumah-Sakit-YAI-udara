import { isRewindEnabled } from "./config";
import { useRewindStore } from "./useRewindStore";
import type {
  RewindClockDomain,
  RewindMarkerKind,
  RewindRuleSnapshot,
  RewindSource,
} from "./types";
import type {
  ClinicalAnalysisResult,
} from "@/lib/clinicalAnalyzer";
import type {
  ClinicalSettings,
  SeatState,
  SeatStatus,
  SourceMode,
} from "@/lib/types";
import type { DerivedMinimalPoseAngles } from "./poseExtractor";

function ruleSnapshotFromSettings(settings: ClinicalSettings): RewindRuleSnapshot {
  return {
    earClosedThreshold: settings.earClosedThreshold,
    headTiltFaintDeg: settings.headTiltFaintDeg,
    painThreshold: settings.painThreshold,
    activeSleepLimitSec:
      settings.timeWarpMode === "JUDGE_5S"
        ? settings.sleepJudgeSec
        : settings.sleepRealSec,
  };
}

let dashboardActive = false;

/**
 * Isolated, fail-safe bridge between WatchGuard clinical engine events and the
 * client-only Rewind recorder.
 *
 * - Strictly no-op when NEXT_PUBLIC_WATCHGUARD_REWIND is disabled or when dashboard is not active.
 * - Wraps every call in try/catch so Rewind can NEVER disrupt clinical vision or ward orchestration.
 */
export const rewindBridge = {
  activateDashboard(initialSeats: SeatState[]) {
    if (!isRewindEnabled()) return;
    dashboardActive = true;
    try {
      const store = useRewindStore.getState();
      if (store.version === 0 && store.incidents.length === 0) {
        store.initializeFromStartup(
          initialSeats.map((s) => ({ id: s.id, label: s.label, status: s.status })),
        );
      }
    } catch {
      /* isolate failure */
    }
  },

  disposeDashboard() {
    dashboardActive = false;
    if (!isRewindEnabled()) return;
    try {
      useRewindStore.getState().resetSession();
    } catch {
      /* isolate failure */
    }
  },

  clearSession() {
    if (!isRewindEnabled()) return;
    try {
      useRewindStore.getState().resetSession();
    } catch {
      /* isolate failure */
    }
  },

  onSourceChanged(_nextMode: SourceMode) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      useRewindStore.getState().endAllSegments("source_change");
    } catch {
      /* isolate failure */
    }
  },

  onCameraSeatRebound(prevSeatId: string) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      useRewindStore.getState().endSegment(prevSeatId, "rebind");
    } catch {
      /* isolate failure */
    }
  },

  onWardReset(freshSeats: SeatState[]) {
    if (!isRewindEnabled()) return;
    try {
      const st = useRewindStore.getState();
      st.resetSession();
      if (dashboardActive) {
        st.initializeFromStartup(
          freshSeats.map((s) => ({ id: s.id, label: s.label, status: s.status })),
        );
      }
    } catch {
      /* isolate failure */
    }
  },

  onAcceptedSimSeat(params: {
    seat: SeatState;
    clockMs: number;
    wallMs: number;
    settings: ClinicalSettings;
    source: "SIM_MANUAL" | "SIM_SURGE";
    correlatedEventId?: string;
    isStepTransition?: boolean;
  }) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      const { seat, clockMs, wallMs, settings, source, correlatedEventId, isStepTransition } =
        params;
      const st = useRewindStore.getState();
      if (seat.status === "EMPTY") {
        st.endSegment(seat.id, "clear");
        return;
      }
      st.recordObservation({
        seatId: seat.id,
        seatLabel: seat.label,
        source,
        clockDomain: "sim_ms",
        timeMs: clockMs,
        wallMs,
        valid: true,
        status: seat.status,
        postureContext: seat.postureContext,
        ear: seat.metrics.ear,
        headTiltDeg: seat.metrics.headTiltDeg,
        eyesClosedSec: seat.metrics.eyesClosedSec,
        painScore: seat.metrics.painScore,
        chestClutchDetected: seat.metrics.chestClutchDetected,
        phoneUseDetected:
          seat.postureContext === "LOOKING_DOWN_PHONE" && seat.status === "SAFE",
        poseFidelity: "derived_unsigned",
        correlatedEventId,
        isStepTransition,
        ruleSnapshot: ruleSnapshotFromSettings(settings),
      });
    } catch {
      /* isolate failure */
    }
  },

  onSimTickFlush(clockMs: number) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      useRewindStore.getState().flushExpiredRecordings("sim_ms", clockMs);
    } catch {
      /* isolate failure */
    }
  },

  onAcceptedVisionUpdate(params: {
    seat: SeatState;
    analysis: ClinicalAnalysisResult;
    sourceNode: "DEMO_CCTV" | "LIVE_CAM" | "MOBILE_NODE";
    settings: ClinicalSettings;
    wallMs: number;
    monotonicMs?: number;
    correlatedEventId?: string;
    poseAngles?: DerivedMinimalPoseAngles;
  }) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      const {
        seat,
        analysis,
        sourceNode,
        settings,
        wallMs,
        correlatedEventId,
        poseAngles,
      } = params;
      const timeMs =
        params.monotonicMs ??
        (typeof performance !== "undefined" ? performance.now() : wallMs);
      const hasSigned = typeof poseAngles?.signedHeadRollDeg === "number";
      const st = useRewindStore.getState();
      st.recordObservation({
        seatId: seat.id,
        seatLabel: seat.label,
        source: sourceNode,
        clockDomain: "monotonic_ms",
        timeMs,
        wallMs,
        valid: analysis.detected,
        status: seat.status,
        postureContext: analysis.postureContext,
        ear: analysis.detected ? analysis.ear : undefined,
        headTiltDeg: analysis.detected ? analysis.headTiltDeg : undefined,
        signedHeadRollDeg: analysis.detected ? poseAngles?.signedHeadRollDeg : undefined,
        signedHeadPitchDeg: analysis.detected ? poseAngles?.signedHeadPitchDeg : undefined,
        eyesClosedSec: analysis.detected ? analysis.eyesClosedSec : undefined,
        painScore: analysis.detected ? analysis.painScore : undefined,
        chestClutchDetected: analysis.detected ? analysis.chestClutchDetected : undefined,
        phoneUseDetected: analysis.detected
          ? analysis.postureContext === "LOOKING_DOWN_PHONE" && seat.status === "SAFE"
          : undefined,
        poseFidelity: hasSigned ? "measured_signed" : "derived_unsigned",
        correlatedEventId,
        isStepTransition: false,
        ruleSnapshot: ruleSnapshotFromSettings(settings),
      });
      st.flushExpiredRecordings("monotonic_ms", timeMs);
    } catch {
      /* isolate failure */
    }
  },

  onAcceptedRemoteUpdate(params: {
    seat: SeatState;
    settings: ClinicalSettings;
    wallMs: number;
    hasMetrics: boolean;
  }) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      const { seat, settings, wallMs, hasMetrics } = params;
      const timeMs = typeof performance !== "undefined" ? performance.now() : wallMs;
      const source: RewindSource = "REMOTE_SYNC";
      useRewindStore.getState().recordObservation({
        seatId: seat.id,
        seatLabel: seat.label,
        source,
        clockDomain: "monotonic_ms",
        timeMs,
        wallMs,
        valid: true,
        status: seat.status,
        postureContext: seat.postureContext,
        ear: hasMetrics ? seat.metrics.ear : undefined,
        headTiltDeg: hasMetrics ? seat.metrics.headTiltDeg : undefined,
        eyesClosedSec: hasMetrics ? seat.metrics.eyesClosedSec : undefined,
        painScore: hasMetrics ? seat.metrics.painScore : undefined,
        poseFidelity: hasMetrics ? "metrics_only" : "event_only",
        isStepTransition: true,
        ruleSnapshot: ruleSnapshotFromSettings(settings),
      });
    } catch {
      /* isolate failure */
    }
  },

  onIntervention(params: {
    seatId: string;
    kind: Extract<RewindMarkerKind, "NURSE_DISPATCHED" | "WELLNESS_CHECKED" | "RESOLVED_SAFE">;
    label: string;
    clockMs: number;
    wallMs: number;
    sourceMode: SourceMode;
    correlatedEventId?: string;
    resultingStatus?: SeatStatus;
  }) {
    if (!isRewindEnabled() || !dashboardActive) return;
    try {
      const st = useRewindStore.getState();
      const latest = st.incidents.find((inc) => inc.seatId === params.seatId);
      const clockDomain: RewindClockDomain =
        latest?.clockDomain ??
        (params.sourceMode === "demo" || params.sourceMode === "webcam"
          ? "monotonic_ms"
          : "sim_ms");
      const timeMs =
        clockDomain === "monotonic_ms"
          ? typeof performance !== "undefined"
            ? performance.now()
            : params.wallMs
          : params.clockMs;
      st.recordInterventionMarker({
        seatId: params.seatId,
        kind: params.kind,
        label: params.label,
        timeMs,
        clockDomain,
        wallMs: params.wallMs,
        correlatedEventId: params.correlatedEventId,
        resultingStatus: params.resultingStatus,
      });
    } catch {
      /* isolate failure */
    }
  },
};
