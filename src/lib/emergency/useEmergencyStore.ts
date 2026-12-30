import { create } from "zustand";
import { EMERGENCY_CONFIG } from "./config";
import {
  acknowledgeEmergencyEpisode,
  createInitialEmergencyState,
  focusEmergencyEpisode,
  reconcileWardIntoEmergency,
} from "./reducer";
import {
  acknowledgeDemoEpisode,
  advanceDemoClock,
  createInactiveDemoState,
  focusDemoEpisode,
  simulateDemoDispatch,
  startTwoEmergencyDemo,
  type EmergencyDemoState,
} from "./demo";
import { clearCriticalDispatchGuardForSeat, resetAllCriticalDispatchGuards } from "./dispatchGuard";
import type {
  EmergencyCameraCommand,
  EmergencyEpisode,
  EmergencyReconcileInput,
  EmergencyReducerState,
  EmergencySavedCameraView,
  EmergencyViewMode,
} from "./types";

/**
 * Isolated client-only Zustand store for Feature #04 — Emergency Command Mode.
 *
 * Strict isolation guarantees:
 * - Zero localStorage / sessionStorage / IndexedDB persistence.
 * - Zero BroadcastChannel writes from Command UI state.
 * - Never calls `selectSeat` or `setSource` just to inspect, highlight, or frame an emergency.
 * - Real dispatch executes strictly through a single injected owner-validated callback.
 */

export type DispatchExecutor = (seatId: string) => { ok: boolean; error?: string };

let registeredDispatchExecutor: DispatchExecutor | null = null;
let registeredOwnerChecker: (() => boolean) | null = null;
let registeredSeatStatusReader: ((seatId: string) => { status: string; found: boolean }) | null = null;
let nextCameraSeq = 1;
const syncInFlightTokens = new Set<string>();

export function registerEmergencyDispatchBoundary(opts: {
  executeFrontdeskDispatch: DispatchExecutor;
  isActiveWardOwner: () => boolean;
  readLatestSeatStatus: (seatId: string) => { status: string; found: boolean };
}) {
  registeredDispatchExecutor = opts.executeFrontdeskDispatch;
  registeredOwnerChecker = opts.isActiveWardOwner;
  registeredSeatStatusReader = opts.readLatestSeatStatus;
}

export function unregisterEmergencyDispatchBoundary() {
  registeredDispatchExecutor = null;
  registeredOwnerChecker = null;
  registeredSeatStatusReader = null;
  syncInFlightTokens.clear();
}

export interface EmergencyStoreState {
  live: EmergencyReducerState;
  demo: EmergencyDemoState;
  /** Optional pre-dispatch dashed route preview (explicit operator request only). */
  routePreviewSeatId: string | null;
  /** Toggle to include optional Doctor Bay return leg on 3D/2D routes. */
  showReturnLeg: boolean;
  /** One-shot 3D camera framing request (consumed once by UnifiedCameraRig). */
  cameraCommand: EmergencyCameraCommand | null;
  /** Saved camera pose before first automatic Emergency framing so exit restores cleanly. */
  savedCameraView: EmergencySavedCameraView | null;
  /** Whether the operator deliberately interacted with 3D orbit/settings during incident. */
  userOverrodeCamera: boolean;
  /** True when this tab is NOT the active ward engine owner (keeps real dispatch read-only). */
  isActiveWardOwner: boolean;
  /** Monotonic tick counter for lightweight shared timer displays. */
  clockTick: number;
}

export interface EmergencyStoreActions {
  // Reconciliation from accepted ward updates
  reconcileWard: (input: EmergencyReconcileInput, opts?: { deferAutoExpand?: boolean }) => void;
  refreshOwnership: () => void;

  // View & Focus Controls (100% independent of useWardStore.selectedSeatId!)
  openCommandPanel: () => void;
  minimizeCommandPanel: () => void;
  returnToDashboard: () => void;
  setViewMode: (mode: EmergencyViewMode) => void;
  focusEpisode: (episodeToken: string) => void;
  acknowledgeFocusedOrToken: (episodeToken: string, currentSimClockMs?: number) => void;

  // Deliberate Real Dispatch (immutable episodeToken + synchronous lock + owner check!)
  dispatchForEpisodeToken: (episodeToken: string, expectedSeatId: string) => {
    ok: boolean;
    reason?: string;
  };

  // 3D Camera & Route Controls (one-shot, cancelable, zero landing-tour impact)
  requestCameraFocusSeat: (seatId: string, immediate?: boolean) => void;
  requestCameraOverview: (immediate?: boolean) => void;
  requestCameraRestore: (immediate?: boolean) => void;
  clearCameraCommand: () => void;
  saveCameraViewIfEmpty: (view: EmergencySavedCameraView) => void;
  markUserOverrodeCamera: () => void;
  setRoutePreviewSeat: (seatId: string | null) => void;
  setShowReturnLeg: (on: boolean) => void;

  // Isolated Two-Emergency Demo Controls (NEVER touches real ward!)
  startTwoEmergencyDemo: (autoPlay?: boolean) => void;
  pauseDemo: () => void;
  resumeDemo: () => void;
  restartDemo: () => void;
  exitDemo: () => void;
  stepDemoTick: (dtMs: number) => void;
  focusDemoToken: (token: string) => void;
  acknowledgeDemoToken: (token: string) => void;
  simulateDemoDispatchToken: (token: string) => void;

  // Lifecycle & Cleanup
  tickSharedClock: () => void;
  resetSession: () => void;
}

export type EmergencyStore = EmergencyStoreState & EmergencyStoreActions;

export const useEmergencyStore = create<EmergencyStore>((set, get) => ({
  live: createInitialEmergencyState(1),
  demo: createInactiveDemoState(),
  routePreviewSeatId: null,
  showReturnLeg: false,
  cameraCommand: null,
  savedCameraView: null,
  userOverrodeCamera: false,
  isActiveWardOwner: true,
  clockTick: 0,

  reconcileWard(input, opts) {
    const cur = get();
    const prevHadCriticalTokens = new Set(
      cur.live.episodes.filter((e) => e.phase === "critical_active").map((e) => e.episodeToken),
    );
    const nextLive = reconcileWardIntoEmergency(cur.live, input, opts);

    // Clear seat dispatch guards for seats that left CRITICAL_FAINT/DISPATCHED
    for (const s of input.seats) {
      if (s.status !== "CRITICAL_FAINT" && s.status !== "DISPATCHED") {
        clearCriticalDispatchGuardForSeat(s.id);
      }
    }

    // Detect if a genuinely NEW real critical episode just arrived
    const newlyArrivedReal = nextLive.episodes.filter(
      (e) =>
        e.phase === "critical_active" &&
        !e.preexistingOnLoad &&
        !prevHadCriticalTokens.has(e.episodeToken),
    );

    let nextDemo = cur.demo;
    let nextCam = cur.cameraCommand;

    // If a genuine new critical incident arrives while the demo is active -> pause & yield immediately!
    if (newlyArrivedReal.length > 0 && cur.demo.active) {
      nextDemo = {
        ...cur.demo,
        active: false,
        playing: false,
        yieldedToRealAlert: true,
      };
      // Expand real command panel immediately on the new real incident
      nextLive.viewMode = opts?.deferAutoExpand ? nextLive.viewMode : "expanded";
      nextLive.focusedEpisodeToken = newlyArrivedReal[0].episodeToken;
    }

    // One-shot 3D camera focus ONLY on initial automatic transition into expanded view
    if (
      cur.live.viewMode === "normal" &&
      nextLive.viewMode === "expanded" &&
      nextLive.focusedEpisodeToken
    ) {
      const focusedEp = nextLive.episodes.find(
        (e) => e.episodeToken === nextLive.focusedEpisodeToken,
      );
      if (focusedEp) {
        nextCam = {
          seq: nextCameraSeq++,
          kind: "focus_seat",
          seatId: focusedEp.seatId,
        };
      }
    }

    set({
      live: nextLive,
      demo: nextDemo,
      cameraCommand: nextCam,
      isActiveWardOwner: registeredOwnerChecker ? registeredOwnerChecker() : true,
    });
  },

  refreshOwnership() {
    set({
      isActiveWardOwner: registeredOwnerChecker ? registeredOwnerChecker() : true,
    });
  },

  openCommandPanel() {
    const cur = get();
    const focused =
      cur.live.episodes.find((e) => e.episodeToken === cur.live.focusedEpisodeToken) ??
      cur.live.episodes[0] ??
      null;
    set({
      live: {
        ...cur.live,
        viewMode: "expanded",
        expansionDeferred: false,
        focusedEpisodeToken: focused?.episodeToken ?? null,
      },
      cameraCommand: focused
        ? { seq: nextCameraSeq++, kind: "focus_seat", seatId: focused.seatId }
        : cur.cameraCommand,
    });
  },

  minimizeCommandPanel() {
    const cur = get();
    if (cur.demo.active) {
      set({ demo: { ...cur.demo, playing: false, active: false } });
      return;
    }
    set({
      live: { ...cur.live, viewMode: "minimized", expansionDeferred: false },
    });
  },

  returnToDashboard() {
    const cur = get();
    const shouldRestoreCam = cur.savedCameraView !== null && !cur.userOverrodeCamera;
    set({
      live: { ...cur.live, viewMode: "normal", expansionDeferred: false },
      demo: createInactiveDemoState(),
      routePreviewSeatId: null,
      cameraCommand: shouldRestoreCam
        ? { seq: nextCameraSeq++, kind: "restore_view" }
        : null,
      savedCameraView: shouldRestoreCam ? cur.savedCameraView : null,
      userOverrodeCamera: false,
    });
  },

  setViewMode(mode) {
    set((s) => ({
      live: { ...s.live, viewMode: mode, expansionDeferred: false },
    }));
  },

  focusEpisode(episodeToken) {
    const cur = get();
    const nextLive = focusEmergencyEpisode(cur.live, episodeToken);
    const ep = nextLive.episodes.find((e) => e.episodeToken === episodeToken);
    set({
      live: nextLive,
      routePreviewSeatId: null,
      cameraCommand: ep
        ? { seq: nextCameraSeq++, kind: "focus_seat", seatId: ep.seatId }
        : cur.cameraCommand,
    });
  },

  acknowledgeFocusedOrToken(episodeToken, currentSimClockMs) {
    const nowMono = typeof performance !== "undefined" ? performance.now() : Date.now();
    const nowWall = Date.now();
    set((s) => ({
      live: acknowledgeEmergencyEpisode(
        s.live,
        episodeToken,
        nowMono,
        nowWall,
        currentSimClockMs,
      ),
    }));
  },

  dispatchForEpisodeToken(episodeToken, expectedSeatId) {
    // 1. Synchronous lock prevents rapid double-click or keyboard repeat immediately
    if (syncInFlightTokens.has(episodeToken)) {
      return { ok: false, reason: "Dispatch already in progress for this episode." };
    }

    const cur = get();
    // 2. Validate active ward engine ownership (never independently mutate a passive tab!)
    const isOwner = registeredOwnerChecker ? registeredOwnerChecker() : false;
    if (!isOwner || !registeredDispatchExecutor || !registeredSeatStatusReader) {
      set({ isActiveWardOwner: false });
      return {
        ok: false,
        reason: "Passive dashboard tab — switch to the active ward tab to dispatch.",
      };
    }

    // 3. Re-read immutable episode & verify exact seat match and active critical phase
    const ep = cur.live.episodes.find((e) => e.episodeToken === episodeToken);
    if (!ep || ep.seatId !== expectedSeatId) {
      return { ok: false, reason: "Target episode changed or no longer matches." };
    }
    if (ep.phase !== "critical_active" || ep.dispatchTxState === "recorded") {
      return { ok: false, reason: "Episode is already dispatched or no longer active." };
    }

    // 4. Re-read latest accepted seat status at mutation boundary
    const latestSeat = registeredSeatStatusReader(expectedSeatId);
    if (!latestSeat.found || latestSeat.status !== "CRITICAL_FAINT") {
      return { ok: false, reason: `Seat ${expectedSeatId} is no longer in CRITICAL_FAINT.` };
    }

    syncInFlightTokens.add(episodeToken);
    set((s) => ({
      live: {
        ...s.live,
        episodes: s.live.episodes.map((item) =>
          item.episodeToken === episodeToken
            ? { ...item, dispatchTxState: "sending", dispatchError: null }
            : item,
        ),
      },
    }));

    try {
      const res = registeredDispatchExecutor(expectedSeatId);
      if (!res.ok) {
        syncInFlightTokens.delete(episodeToken);
        set((s) => ({
          live: {
            ...s.live,
            episodes: s.live.episodes.map((item) =>
              item.episodeToken === episodeToken
                ? {
                    ...item,
                    dispatchTxState: "failed",
                    dispatchError: res.error || "Dispatch rejected by ward boundary.",
                  }
                : item,
            ),
          },
        }));
        return { ok: false, reason: res.error };
      }

      // Verify immediate local store transition or mark unconfirmed after timeout
      const postSeat = registeredSeatStatusReader(expectedSeatId);
      if (postSeat.status === "DISPATCHED") {
        syncInFlightTokens.delete(episodeToken);
        return { ok: true };
      }

      if (typeof window !== "undefined") {
        window.setTimeout(() => {
          syncInFlightTokens.delete(episodeToken);
          const after = get().live.episodes.find((e) => e.episodeToken === episodeToken);
          if (after && after.dispatchTxState === "sending") {
            set((s) => ({
              live: {
                ...s.live,
                episodes: s.live.episodes.map((item) =>
                  item.episodeToken === episodeToken
                    ? {
                        ...item,
                        dispatchTxState: "unconfirmed",
                        dispatchError: "Unconfirmed · Check ward status before retrying.",
                      }
                    : item,
                ),
              },
            }));
          }
        }, EMERGENCY_CONFIG.dispatchConfirmTimeoutMs);
      } else {
        syncInFlightTokens.delete(episodeToken);
      }
      return { ok: true };
    } catch (err) {
      syncInFlightTokens.delete(episodeToken);
      const msg = err instanceof Error ? err.message : "Dispatch failed unexpectedly.";
      set((s) => ({
        live: {
          ...s.live,
          episodes: s.live.episodes.map((item) =>
            item.episodeToken === episodeToken
              ? { ...item, dispatchTxState: "failed", dispatchError: msg }
              : item,
          ),
        },
      }));
      return { ok: false, reason: msg };
    }
  },

  requestCameraFocusSeat(seatId, immediate = false) {
    set({
      cameraCommand: { seq: nextCameraSeq++, kind: "focus_seat", seatId, immediate },
    });
  },

  requestCameraOverview(immediate = false) {
    set({
      cameraCommand: { seq: nextCameraSeq++, kind: "room_overview", immediate },
    });
  },

  requestCameraRestore(immediate = false) {
    set({
      cameraCommand: { seq: nextCameraSeq++, kind: "restore_view", immediate },
      userOverrodeCamera: false,
    });
  },

  clearCameraCommand() {
    set({ cameraCommand: null });
  },

  saveCameraViewIfEmpty(view) {
    if (!get().savedCameraView) {
      set({ savedCameraView: view });
    }
  },

  markUserOverrodeCamera() {
    if (!get().userOverrodeCamera) {
      set({ userOverrodeCamera: true });
    }
  },

  setRoutePreviewSeat(seatId) {
    set({ routePreviewSeatId: seatId });
  },

  setShowReturnLeg(on) {
    set({ showReturnLeg: on });
  },

  startTwoEmergencyDemo(autoPlay = true) {
    const nextDemo = startTwoEmergencyDemo(autoPlay);
    set({
      demo: nextDemo,
      routePreviewSeatId: null,
      cameraCommand: { seq: nextCameraSeq++, kind: "focus_seat", seatId: "A4" },
    });
  },

  pauseDemo() {
    set((s) => ({ demo: { ...s.demo, playing: false } }));
  },

  resumeDemo() {
    set((s) => ({
      demo: s.demo.active ? { ...s.demo, playing: true } : s.demo,
    }));
  },

  restartDemo() {
    set({
      demo: startTwoEmergencyDemo(true),
      routePreviewSeatId: null,
      cameraCommand: { seq: nextCameraSeq++, kind: "focus_seat", seatId: "A4" },
    });
  },

  exitDemo() {
    const cur = get();
    const shouldRestore = cur.savedCameraView !== null && !cur.userOverrodeCamera;
    set({
      demo: createInactiveDemoState(),
      routePreviewSeatId: null,
      cameraCommand: shouldRestore
        ? { seq: nextCameraSeq++, kind: "restore_view" }
        : null,
    });
  },

  stepDemoTick(dtMs) {
    const cur = get();
    if (!cur.demo.active || !cur.demo.playing) return;
    set({ demo: advanceDemoClock(cur.demo, dtMs) });
  },

  focusDemoToken(token) {
    const cur = get();
    const nextDemo = focusDemoEpisode(cur.demo, token);
    const ep = nextDemo.episodes.find((e) => e.episodeToken === token);
    set({
      demo: nextDemo,
      routePreviewSeatId: null,
      cameraCommand: ep
        ? { seq: nextCameraSeq++, kind: "focus_seat", seatId: ep.seatId }
        : cur.cameraCommand,
    });
  },

  acknowledgeDemoToken(token) {
    set((s) => ({ demo: acknowledgeDemoEpisode(s.demo, token) }));
  },

  simulateDemoDispatchToken(token) {
    set((s) => ({
      demo: simulateDemoDispatch(s.demo, token),
      routePreviewSeatId: null,
    }));
  },

  tickSharedClock() {
    set((s) => ({ clockTick: (s.clockTick + 1) % 1_000_000 }));
  },

  resetSession() {
    syncInFlightTokens.clear();
    resetAllCriticalDispatchGuards();
    set((s) => ({
      live: createInitialEmergencyState(s.live.sessionGeneration + 1),
      demo: createInactiveDemoState(),
      routePreviewSeatId: null,
      showReturnLeg: false,
      cameraCommand: null,
      savedCameraView: null,
      userOverrodeCamera: false,
    }));
  },
}));

/** Helper selector returning active episode list & focused episode (demo vs live cleanly separated). */
export function selectActiveEmergencyContext(state: EmergencyStoreState): {
  isDemo: boolean;
  episodes: EmergencyEpisode[];
  focusedEpisode: EmergencyEpisode | null;
} {
  if (state.demo.active) {
    const focused =
      state.demo.episodes.find((e) => e.episodeToken === state.demo.focusedEpisodeToken) ??
      state.demo.episodes[0] ??
      null;
    return { isDemo: true, episodes: state.demo.episodes, focusedEpisode: focused };
  }
  const focused =
    state.live.episodes.find((e) => e.episodeToken === state.live.focusedEpisodeToken) ??
    state.live.episodes[0] ??
    null;
  return { isDemo: false, episodes: state.live.episodes, focusedEpisode: focused };
}
