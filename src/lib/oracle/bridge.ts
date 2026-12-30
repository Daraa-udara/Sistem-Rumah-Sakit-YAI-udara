import { isOracleEnabled } from "./config";
import { useOracleStore } from "./useOracleStore";
import type {
  OracleGestureZone,
  OracleLifecycleState,
  OracleSourceKind,
} from "./types";
import type { SeatStatus } from "@/lib/types";

let dashboardActive = false;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;

/**
 * Isolated, fail-safe bridge between existing WatchGuard hooks and WatchGuard Oracle.
 *
 * - 100% no-op when NEXT_PUBLIC_WATCHGUARD_ORACLE is disabled (zero timers, buffers, or subscriptions).
 * - Never throws back into ClinicalVisionMonitor, clinicalAnalyzer, or wardEngine.
 * - Never writes back to ward state, clinical alerts, audit, SBAR, audio, Rewind, or Guardian Vision.
 */
export const oracleBridge = {
  activateDashboard() {
    if (!isOracleEnabled()) return;
    dashboardActive = true;
    try {
      if (typeof window !== "undefined" && !watchdogTimer) {
        // Independent 500ms watchdog detects missing callbacks (>2s) & throttles live UI refresh to <= 1 Hz
        watchdogTimer = setInterval(() => {
          if (!dashboardActive) return;
          try {
            useOracleStore.getState().tickWatchdogAndRefresh(performance.now());
          } catch {
            /* isolate failure */
          }
        }, 500);
      }
      if (typeof document !== "undefined" && !visibilityHandler) {
        visibilityHandler = () => {
          if (!dashboardActive) return;
          try {
            useOracleStore.getState().setDocumentHidden(document.hidden, performance.now());
          } catch {
            /* isolate failure */
          }
        };
        document.addEventListener("visibilitychange", visibilityHandler);
      }
    } catch {
      /* isolate failure */
    }
  },

  disposeDashboard() {
    dashboardActive = false;
    if (watchdogTimer) {
      clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
    if (typeof document !== "undefined" && visibilityHandler) {
      document.removeEventListener("visibilitychange", visibilityHandler);
      visibilityHandler = null;
    }
    if (!isOracleEnabled()) return;
    try {
      useOracleStore.getState().resetAllSessions();
    } catch {
      /* isolate failure */
    }
  },

  clearAllSessions() {
    if (!isOracleEnabled()) return;
    try {
      useOracleStore.getState().resetAllSessions();
    } catch {
      /* isolate failure */
    }
  },

  bindOpticalSource(params: {
    seatId: string;
    sourceKind: OracleSourceKind;
    mediaTimeSec?: number;
    lifecycle?: OracleLifecycleState;
  }): number {
    if (!isOracleEnabled() || !dashboardActive) return 0;
    try {
      const isMedia = params.sourceKind === "demo_clip" || params.sourceKind === "uploaded_file";
      const sessionStartMs =
        isMedia && typeof params.mediaTimeSec === "number" && Number.isFinite(params.mediaTimeSec)
          ? Math.max(0, Math.round(params.mediaTimeSec * 1000))
          : performance.now();
      return useOracleStore.getState().bindLiveSource({
        seatId: params.seatId,
        sourceKind: params.sourceKind,
        sessionStartMs,
        sessionStartWallMs: Date.now(),
        lifecycle: params.lifecycle ?? "active",
      });
    } catch {
      return 0;
    }
  },

  unassignSeat(seatId: string) {
    if (!isOracleEnabled() || !dashboardActive) return;
    try {
      useOracleStore.getState().unassignSeat(seatId);
    } catch {
      /* isolate */
    }
  },

  setLifecycle(params: {
    seatId: string;
    generationId: number;
    lifecycle: OracleLifecycleState;
    mediaTimeSec?: number;
  }) {
    if (!isOracleEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      const nowMs =
        typeof params.mediaTimeSec === "number" && Number.isFinite(params.mediaTimeSec)
          ? Math.max(0, Math.round(params.mediaTimeSec * 1000))
          : performance.now();
      useOracleStore
        .getState()
        .setSeatLifecycle(params.seatId, params.generationId, params.lifecycle, nowMs);
    } catch {
      /* isolate */
    }
  },

  /**
   * Captures derived scalar & boolean metadata from a distinct fresh inference run
   * (called right after analyzeFrame, before visualMeta is discarded).
   */
  onFreshVisionFrame(params: {
    seatId: string;
    generationId: number;
    sourceKind: OracleSourceKind;
    mediaTimeSec?: number;
    frameId: number;
    faceRan: boolean;
    faceDetected: boolean;
    hasFaceBlendshapes: boolean;
    facialIndex?: number | null;
    hasValidEyeLandmarks: boolean;
    headRollDeg?: number | null;
    isEyesClosed?: boolean | null;
    isPhoneLookdownGuard?: boolean | null;
    poseRan: boolean;
    poseDetected: boolean;
    severeBodySlump?: boolean | null;
    gestureDetected?: boolean | null;
    gestureZones?: readonly OracleGestureZone[];
    luminanceFresh?: boolean;
    luminancePct?: number | null;
  }) {
    if (!isOracleEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      const isMedia = params.sourceKind === "demo_clip" || params.sourceKind === "uploaded_file";
      const timeMs =
        isMedia && typeof params.mediaTimeSec === "number" && Number.isFinite(params.mediaTimeSec)
          ? Math.max(0, Math.round(params.mediaTimeSec * 1000))
          : performance.now();
      useOracleStore.getState().ingestLiveObservation({
        seatId: params.seatId,
        generationId: params.generationId,
        timeMs,
        wallMs: Date.now(),
        frameId: params.frameId,
        faceRan: params.faceRan,
        faceDetected: params.faceDetected,
        hasFaceBlendshapes: params.hasFaceBlendshapes,
        facialIndex: params.facialIndex,
        hasValidEyeLandmarks: params.hasValidEyeLandmarks,
        headRollDeg: params.headRollDeg,
        isEyesClosed: params.isEyesClosed,
        isPhoneLookdownGuard: params.isPhoneLookdownGuard,
        poseRan: params.poseRan,
        poseDetected: params.poseDetected,
        severeBodySlump: params.severeBodySlump,
        gestureDetected: params.gestureDetected,
        gestureZones: params.gestureZones,
        luminanceFresh: params.luminanceFresh,
        luminancePct: params.luminancePct,
      });
    } catch {
      /* isolate */
    }
  },

  /** Called ONLY when wardEngine genuinely accepts a clinical event (after dispatch/override checks). */
  onAcceptedClinicalEvent(params: {
    seatId: string;
    eventId: string;
    label: string;
    status?: SeatStatus;
    wallMs: number;
  }) {
    if (!isOracleEnabled() || !dashboardActive) return;
    try {
      useOracleStore
        .getState()
        .recordAcceptedEvent(
          params.seatId,
          params.eventId,
          params.label,
          params.status,
          performance.now(),
          params.wallMs,
        );
    } catch {
      /* isolate */
    }
  },

  onRemoteSnapshot(seatId: string, wallMs: number) {
    if (!isOracleEnabled() || !dashboardActive) return;
    try {
      useOracleStore.getState().recordRemoteSnapshot(seatId, performance.now(), wallMs);
    } catch {
      /* isolate */
    }
  },

  onObservedScenarioTransition(seatId: string, status: SeatStatus, label: string, wallMs: number) {
    if (!isOracleEnabled() || !dashboardActive) return;
    try {
      useOracleStore
        .getState()
        .recordSimulationTransition(seatId, status, label, performance.now(), wallMs);
    } catch {
      /* isolate */
    }
  },

  onSeatClearedOrReused(seatId: string) {
    if (!isOracleEnabled() || !dashboardActive) return;
    try {
      useOracleStore.getState().unassignSeat(seatId);
    } catch {
      /* isolate */
    }
  },

  onIncompatibleAnalyzerSettingChanged() {
    if (!isOracleEnabled() || !dashboardActive) return;
    try {
      useOracleStore.getState().handleIncompatibleThresholdChange();
    } catch {
      /* isolate */
    }
  },
};
