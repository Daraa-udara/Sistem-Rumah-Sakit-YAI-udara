import { isGuardianVisionEnabled } from "./config";
import { hasValidFaceLandmarks, hasValidShoulderLandmarks, type MinimalLandmarkPoint } from "./signalMachine";
import { useGuardianStore } from "./useGuardianStore";
import type { GuardianLifecycle, GuardianSourceKind } from "./signalTypes";

let dashboardActive = false;
let watchdogTimer: ReturnType<typeof setInterval> | null = null;
let visibilityHandler: (() => void) | null = null;

/**
 * Isolated, fail-safe bridge between WatchGuard clinical vision / ward lifecycle
 * and Guardian Vision.
 *
 * - 100% no-op when NEXT_PUBLIC_WATCHGUARD_GUARDIAN_VISION is disabled.
 * - Never throws back into ClinicalVisionMonitor or wardEngine.
 * - Never writes to ward state, clinical alerts, audit, SBAR, audio, or Rewind.
 */
export const guardianBridge = {
  activateDashboard() {
    if (!isGuardianVisionEnabled()) return;
    dashboardActive = true;
    try {
      if (typeof window !== "undefined" && !watchdogTimer) {
        // Independent low-frequency watchdog (500ms) detects stalled video or absent detector callbacks
        watchdogTimer = setInterval(() => {
          if (!dashboardActive) return;
          try {
            useGuardianStore.getState().tickWatchdog(performance.now(), Date.now());
          } catch {
            /* isolate failure */
          }
        }, 500);
      }
      if (typeof document !== "undefined" && !visibilityHandler) {
        visibilityHandler = () => {
          if (!dashboardActive) return;
          try {
            useGuardianStore
              .getState()
              .setDocumentHidden(document.hidden, performance.now(), Date.now());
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
    if (!isGuardianVisionEnabled()) return;
    try {
      useGuardianStore.getState().resetSession();
    } catch {
      /* isolate failure */
    }
  },

  clearSession() {
    if (!isGuardianVisionEnabled()) return;
    try {
      useGuardianStore.getState().resetSession();
    } catch {
      /* isolate failure */
    }
  },

  bindOpticalSource(params: {
    seatId: string;
    sourceKind: GuardianSourceKind;
    lifecycle: GuardianLifecycle;
    errorMessage?: string | null;
    privacyWireframeOverlay?: boolean;
  }): number {
    if (!isGuardianVisionEnabled() || !dashboardActive) return 0;
    try {
      return useGuardianStore.getState().bindSource({
        ...params,
        nowMs: performance.now(),
        wallMs: Date.now(),
      });
    } catch {
      return 0;
    }
  },

  unassignSeat(seatId: string, reason?: string) {
    if (!isGuardianVisionEnabled() || !dashboardActive) return;
    try {
      useGuardianStore.getState().unassignSeat(seatId, performance.now(), Date.now(), reason);
    } catch {
      /* isolate */
    }
  },

  updateLifecycle(params: {
    seatId: string;
    generationId: number;
    lifecycle: GuardianLifecycle;
    trackMuted?: boolean;
    errorMessage?: string | null;
  }) {
    if (!isGuardianVisionEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      useGuardianStore.getState().updateLifecycle({
        ...params,
        nowMs: performance.now(),
        wallMs: Date.now(),
      });
    } catch {
      /* isolate */
    }
  },

  onVideoFrame(params: {
    seatId: string;
    generationId: number;
    mediaTimeSec?: number;
    viaRvfc?: boolean;
    isSeekOrLoop?: boolean;
  }) {
    if (!isGuardianVisionEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      useGuardianStore.getState().onVideoFrame({
        ...params,
        nowMs: performance.now(),
        wallMs: Date.now(),
      });
    } catch {
      /* isolate */
    }
  },

  onFreshFaceRun(params: {
    seatId: string;
    generationId: number;
    faceLandmarks?: readonly MinimalLandmarkPoint[] | null;
    failed?: boolean;
    errorMessage?: string | null;
  }) {
    if (!isGuardianVisionEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      // Immediately evaluate validity boolean and discard raw landmark reference!
      const found = !params.failed && hasValidFaceLandmarks(params.faceLandmarks);
      useGuardianStore.getState().onFaceResult({
        seatId: params.seatId,
        generationId: params.generationId,
        nowMs: performance.now(),
        wallMs: Date.now(),
        ran: true,
        found,
        failed: params.failed,
        errorMessage: params.errorMessage,
      });
    } catch {
      /* isolate */
    }
  },

  onFreshPoseRun(params: {
    seatId: string;
    generationId: number;
    poseLandmarks?: readonly MinimalLandmarkPoint[] | null;
    failed?: boolean;
    errorMessage?: string | null;
  }) {
    if (!isGuardianVisionEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      // Immediately evaluate shoulder landmarks (11 & 12) boolean and discard raw landmark reference!
      const shouldersFound = !params.failed && hasValidShoulderLandmarks(params.poseLandmarks);
      useGuardianStore.getState().onPoseResult({
        seatId: params.seatId,
        generationId: params.generationId,
        nowMs: performance.now(),
        wallMs: Date.now(),
        ran: true,
        shouldersFound,
        failed: params.failed,
        errorMessage: params.errorMessage,
      });
    } catch {
      /* isolate */
    }
  },

  onLuminanceRead(params: {
    seatId: string;
    generationId: number;
    luminancePct: number;
    isFreshSample: boolean;
  }) {
    if (!isGuardianVisionEnabled() || !dashboardActive || params.generationId <= 0) return;
    try {
      useGuardianStore.getState().onLuminanceSample({
        ...params,
        nowMs: performance.now(),
        wallMs: Date.now(),
      });
    } catch {
      /* isolate */
    }
  },

  onRemoteSeatSnapshot(seatId: string, wallMs: number) {
    if (!isGuardianVisionEnabled() || !dashboardActive) return;
    try {
      useGuardianStore.getState().onRemoteTelemetryReceipt(seatId, performance.now(), wallMs);
    } catch {
      /* isolate */
    }
  },
};
