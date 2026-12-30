// Isolated client-only Zustand store for WatchGuard Guardian Vision (Feature 02).
// Strictly separated from useWardStore and useRewindStore:
// - Never persists to localStorage/IndexedDB
// - Never broadcasts across tabs or writes to Firebase/Gemini/analytics/URLs
// - Never modifies selectedSeatId, source mode, clinical alerts, audio, audit, or Rewind!

import { create } from "zustand";
import { isGuardianVisionEnabled } from "./config";
import { GuardianSignalEngine } from "./signalMachine";
import { evaluateSignalDemoAt, SIGNAL_DEMO_DURATION_SEC } from "./signalDemo";
import {
  A4_BLIND_SPOT_SCREEN_PRESET,
  createDefaultPrivacyScreen,
  createDefaultVirtualCameras,
  type PrivacyScreenState,
  type VirtualCameraConfig,
} from "./roomMetadata";
import { evaluateRoomCoverage, type RoomCoverageEvaluation } from "./geometry";
import { findBetterCameraAngle, type AngleRecommendation } from "./angleOptimizer";
import type {
  GuardianLifecycle,
  GuardianSeatSignalSnapshot,
  GuardianSignalSummary,
  GuardianSourceKind,
  GuardianTransitionEntry,
} from "./signalTypes";

export type GuardianTab = "signal" | "planner";
export type GuardianSeatFilter = "all" | "issues" | "assigned";

interface PlannerSnapshot {
  cameras: VirtualCameraConfig[];
  screen: PrivacyScreenState;
}

export interface GuardianStoreState {
  version: number;
  /** Panel UI state (completely independent of ward's selectedSeatId and SourceMode!). */
  isOpen: boolean;
  activeTab: GuardianTab;
  focusedSeatId: string;
  seatFilter: GuardianSeatFilter;
  show3DOverlay: boolean;

  /** Live Signal Health snapshots (derived from real on-device MediaPipe/video adapter). */
  liveSeats: Record<string, GuardianSeatSignalSnapshot>;
  liveSummary: GuardianSignalSummary;
  liveTransitions: GuardianTransitionEntry[];

  /** Isolated "Try signal loss" synthetic demo state (never mixes with live counts or history). */
  demoActive: boolean;
  demoPlaying: boolean;
  demoElapsedSec: number;
  demoStageId: string;
  demoSeats: Record<string, GuardianSeatSignalSnapshot>;
  demoTransitions: GuardianTransitionEntry[];

  /** Virtual Coverage Planner state (shared by 2D SVG plan and 3D overlay). */
  selectedCameraId: VirtualCameraConfig["id"];
  cameras: VirtualCameraConfig[];
  screen: PrivacyScreenState;
  coverage: RoomCoverageEvaluation;
  recommendation: AngleRecommendation | null;
  previewingRecommendation: boolean;
  undoStack: PlannerSnapshot[];
}

export interface GuardianStoreActions {
  // Panel & navigation (zero ward side effects)
  openInspector: (opts?: { tab?: GuardianTab; seatId?: string }) => void;
  closeInspector: () => void;
  setActiveTab: (tab: GuardianTab) => void;
  setFocusedSeatId: (seatId: string) => void;
  setSeatFilter: (filter: GuardianSeatFilter) => void;
  setShow3DOverlay: (on: boolean) => void;

  // Signal monitor engine ingestion (gated; called via bridge only when enabled)
  bindSource: (params: {
    seatId: string;
    sourceKind: GuardianSourceKind;
    lifecycle: GuardianLifecycle;
    nowMs: number;
    wallMs?: number;
    errorMessage?: string | null;
    privacyWireframeOverlay?: boolean;
  }) => number;
  unassignSeat: (seatId: string, nowMs: number, wallMs?: number, reason?: string) => void;
  updateLifecycle: (params: {
    seatId: string;
    generationId: number;
    lifecycle: GuardianLifecycle;
    nowMs: number;
    wallMs?: number;
    trackMuted?: boolean;
    errorMessage?: string | null;
  }) => void;
  setDocumentHidden: (hidden: boolean, nowMs: number, wallMs?: number) => void;
  onVideoFrame: (params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    mediaTimeSec?: number;
    viaRvfc?: boolean;
    isSeekOrLoop?: boolean;
  }) => void;
  onFaceResult: (params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    ran: boolean;
    found: boolean;
    failed?: boolean;
    errorMessage?: string | null;
  }) => void;
  onPoseResult: (params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    ran: boolean;
    shouldersFound: boolean;
    failed?: boolean;
    errorMessage?: string | null;
  }) => void;
  onLuminanceSample: (params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    luminancePct: number;
    isFreshSample: boolean;
  }) => void;
  onRemoteTelemetryReceipt: (seatId: string, nowMs: number, wallMs?: number) => void;
  tickWatchdog: (nowMs: number, wallMs?: number) => void;
  recheckSeat: (seatId: string) => void;

  // Isolated "Try signal loss" demo controls
  startSignalDemo: (stageSec?: number) => void;
  stopSignalDemo: () => void;
  setDemoPlaying: (playing: boolean) => void;
  setDemoElapsedSec: (sec: number) => void;
  jumpDemoStage: (sec: number) => void;

  // Coverage Planner controls (shared by 2D SVG & 3D overlay)
  selectCamera: (id: VirtualCameraConfig["id"]) => void;
  updateCamera: (id: VirtualCameraConfig["id"], patch: Partial<VirtualCameraConfig>) => void;
  updateScreen: (patch: Partial<PrivacyScreenState>) => void;
  triggerA4BlindSpotPreset: () => void;
  moveScreenOutOfWay: () => void;
  runAngleOptimizer: () => void;
  setPreviewingRecommendation: (on: boolean) => void;
  applyRecommendation: () => void;
  dismissRecommendation: () => void;
  undoPlanner: () => void;
  resetPlanner: () => void;

  // Session disposal
  resetSession: () => void;
}

export type GuardianStore = GuardianStoreState & GuardianStoreActions;

const engine = new GuardianSignalEngine({}, 0);
const initialCameras = createDefaultVirtualCameras();
const initialScreen = createDefaultPrivacyScreen();
const initialCoverage = evaluateRoomCoverage(initialCameras, initialScreen);
const initialDemo = evaluateSignalDemoAt(8.5); // Default preview at Seat A4 face missing 4s

let lastLiveCommitMs = 0;

function readLiveState(nowMs: number, wallMs = Date.now()) {
  const liveSeats = engine.getSeatSnapshots(nowMs, wallMs);
  const liveSummary = engine.getSummary(liveSeats);
  const liveTransitions = [...engine.getTransitions()];
  return { liveSeats, liveSummary, liveTransitions };
}

function cloneCameras(cams: readonly VirtualCameraConfig[]): VirtualCameraConfig[] {
  return cams.map((c) => ({ ...c }));
}

export const useGuardianStore = create<GuardianStore>((set, get) => {
  const bootLive = readLiveState(0, 0);

  const commitLiveThrottled = (nowMs: number, wallMs: number, force = false) => {
    const cur = get();
    if (!force && !cur.isOpen && nowMs - lastLiveCommitMs < 600) return;
    if (!force && cur.isOpen && nowMs - lastLiveCommitMs < 250) return;
    lastLiveCommitMs = nowMs;
    const next = readLiveState(nowMs, wallMs);
    set((s) => ({ version: s.version + 1, ...next }));
  };

  return {
    version: 0,
    isOpen: false,
    activeTab: "signal",
    focusedSeatId: "A4",
    seatFilter: "all",
    show3DOverlay: false,

    ...bootLive,

    demoActive: false,
    demoPlaying: false,
    demoElapsedSec: 8.5,
    demoStageId: initialDemo.activeStageId,
    demoSeats: initialDemo.seats,
    demoTransitions: initialDemo.transitions,

    selectedCameraId: "V1",
    cameras: initialCameras,
    screen: initialScreen,
    coverage: initialCoverage,
    recommendation: null,
    previewingRecommendation: false,
    undoStack: [],

    openInspector: (opts) =>
      set((s) => ({
        isOpen: true,
        activeTab: opts?.tab ?? s.activeTab,
        focusedSeatId: opts?.seatId ?? s.focusedSeatId,
        show3DOverlay: opts?.tab === "planner" ? true : s.show3DOverlay,
      })),

    closeInspector: () => set({ isOpen: false, demoPlaying: false }),
    setActiveTab: (activeTab) =>
      set((s) => ({
        activeTab,
        show3DOverlay: activeTab === "planner" ? true : s.show3DOverlay,
      })),
    setFocusedSeatId: (focusedSeatId) => set({ focusedSeatId }),
    setSeatFilter: (seatFilter) => set({ seatFilter }),
    setShow3DOverlay: (show3DOverlay) => set({ show3DOverlay }),

    bindSource: (params) => {
      if (!isGuardianVisionEnabled()) return 0;
      const gen = engine.bindSource(params);
      commitLiveThrottled(params.nowMs, params.wallMs ?? Date.now(), true);
      return gen;
    },

    unassignSeat: (seatId, nowMs, wallMs = Date.now(), reason) => {
      if (!isGuardianVisionEnabled()) return;
      engine.unassignSeat(seatId, nowMs, wallMs, reason);
      commitLiveThrottled(nowMs, wallMs, true);
    },

    updateLifecycle: (params) => {
      if (!isGuardianVisionEnabled()) return;
      if (engine.updateLifecycle(params)) {
        commitLiveThrottled(params.nowMs, params.wallMs ?? Date.now(), true);
      }
    },

    setDocumentHidden: (hidden, nowMs, wallMs = Date.now()) => {
      if (!isGuardianVisionEnabled()) return;
      engine.setDocumentHidden(hidden, nowMs, wallMs);
      commitLiveThrottled(nowMs, wallMs, true);
    },

    onVideoFrame: (params) => {
      if (!isGuardianVisionEnabled()) return;
      if (engine.onVideoFrame(params)) {
        commitLiveThrottled(params.nowMs, params.wallMs ?? Date.now(), false);
      }
    },

    onFaceResult: (params) => {
      if (!isGuardianVisionEnabled()) return;
      if (engine.onFaceResult(params)) {
        commitLiveThrottled(params.nowMs, params.wallMs ?? Date.now(), Boolean(params.failed));
      }
    },

    onPoseResult: (params) => {
      if (!isGuardianVisionEnabled()) return;
      if (engine.onPoseResult(params)) {
        commitLiveThrottled(params.nowMs, params.wallMs ?? Date.now(), Boolean(params.failed));
      }
    },

    onLuminanceSample: (params) => {
      if (!isGuardianVisionEnabled()) return;
      if (engine.onLuminanceSample(params)) {
        commitLiveThrottled(params.nowMs, params.wallMs ?? Date.now(), false);
      }
    },

    onRemoteTelemetryReceipt: (seatId, nowMs, wallMs = Date.now()) => {
      if (!isGuardianVisionEnabled()) return;
      engine.onRemoteTelemetryReceipt(seatId, nowMs, wallMs);
      commitLiveThrottled(nowMs, wallMs, false);
    },

    tickWatchdog: (nowMs, wallMs = Date.now()) => {
      if (!isGuardianVisionEnabled()) return;
      engine.tickWatchdog(nowMs, wallMs);
      commitLiveThrottled(nowMs, wallMs, get().isOpen);
    },

    recheckSeat: (seatId) => {
      if (!isGuardianVisionEnabled()) return;
      const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      engine.startRecheck(seatId, nowMs);
      commitLiveThrottled(nowMs, Date.now(), true);
    },

    // Isolated synthetic "Try signal loss" walkthrough
    startSignalDemo: (stageSec = 8.5) => {
      const clamped = Math.max(0, Math.min(SIGNAL_DEMO_DURATION_SEC, stageSec));
      const snap = evaluateSignalDemoAt(clamped);
      set({
        isOpen: true,
        activeTab: "signal",
        focusedSeatId: "A4",
        demoActive: true,
        demoPlaying: false,
        demoElapsedSec: clamped,
        demoStageId: snap.activeStageId,
        demoSeats: snap.seats,
        demoTransitions: snap.transitions,
      });
    },

    stopSignalDemo: () => set({ demoActive: false, demoPlaying: false }),

    setDemoPlaying: (demoPlaying) => set({ demoPlaying }),

    setDemoElapsedSec: (sec) => {
      const clamped = Math.max(0, Math.min(SIGNAL_DEMO_DURATION_SEC, sec));
      const snap = evaluateSignalDemoAt(clamped);
      set({
        demoElapsedSec: clamped,
        demoStageId: snap.activeStageId,
        demoSeats: snap.seats,
        demoTransitions: snap.transitions,
        ...(clamped >= SIGNAL_DEMO_DURATION_SEC ? { demoPlaying: false } : {}),
      });
    },

    jumpDemoStage: (sec) => {
      const clamped = Math.max(0, Math.min(SIGNAL_DEMO_DURATION_SEC, sec));
      const snap = evaluateSignalDemoAt(clamped);
      set({
        demoActive: true,
        demoPlaying: false,
        demoElapsedSec: clamped,
        demoStageId: snap.activeStageId,
        demoSeats: snap.seats,
        demoTransitions: snap.transitions,
      });
    },

    // Coverage Planner actions (pure geometry evaluation ONLY on state change!)
    selectCamera: (selectedCameraId) => set({ selectedCameraId }),

    updateCamera: (id, patch) => {
      const s = get();
      const undoEntry: PlannerSnapshot = { cameras: cloneCameras(s.cameras), screen: { ...s.screen } };
      const nextCameras = s.cameras.map((c) => (c.id === id ? { ...c, ...patch } : c));
      set({
        cameras: nextCameras,
        coverage: evaluateRoomCoverage(nextCameras, s.screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [...s.undoStack.slice(-14), undoEntry],
      });
    },

    updateScreen: (patch) => {
      const s = get();
      const undoEntry: PlannerSnapshot = { cameras: cloneCameras(s.cameras), screen: { ...s.screen } };
      const nextScreen = { ...s.screen, ...patch };
      set({
        screen: nextScreen,
        coverage: evaluateRoomCoverage(s.cameras, nextScreen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [...s.undoStack.slice(-14), undoEntry],
      });
    },

    triggerA4BlindSpotPreset: () => {
      const s = get();
      const undoEntry: PlannerSnapshot = { cameras: cloneCameras(s.cameras), screen: { ...s.screen } };
      const cams = createDefaultVirtualCameras();
      const screen = { ...A4_BLIND_SPOT_SCREEN_PRESET };
      set({
        isOpen: true,
        activeTab: "planner",
        show3DOverlay: true,
        focusedSeatId: "A4",
        selectedCameraId: "V1",
        cameras: cams,
        screen,
        coverage: evaluateRoomCoverage(cams, screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [...s.undoStack.slice(-14), undoEntry],
      });
    },

    moveScreenOutOfWay: () => {
      const s = get();
      const undoEntry: PlannerSnapshot = { cameras: cloneCameras(s.cameras), screen: { ...s.screen } };
      const screen = createDefaultPrivacyScreen();
      set({
        screen,
        coverage: evaluateRoomCoverage(s.cameras, screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [...s.undoStack.slice(-14), undoEntry],
      });
    },

    runAngleOptimizer: () => {
      const s = get();
      const rec = findBetterCameraAngle({
        cameras: s.cameras,
        screen: s.screen,
        focusedSeatId: s.focusedSeatId,
      });
      set({
        recommendation: rec,
        previewingRecommendation: rec.found,
        selectedCameraId: rec.cameraId ?? s.selectedCameraId,
      });
    },

    setPreviewingRecommendation: (previewingRecommendation) => set({ previewingRecommendation }),

    applyRecommendation: () => {
      const s = get();
      const rec = s.recommendation;
      if (!rec || !rec.found) return;
      const undoEntry: PlannerSnapshot = { cameras: cloneCameras(s.cameras), screen: { ...s.screen } };
      const applied = cloneCameras(rec.candidateCameras);
      set({
        cameras: applied,
        coverage: evaluateRoomCoverage(applied, s.screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [...s.undoStack.slice(-14), undoEntry],
      });
    },

    dismissRecommendation: () =>
      set({ recommendation: null, previewingRecommendation: false }),

    undoPlanner: () => {
      const s = get();
      if (s.undoStack.length === 0) return;
      const prev = s.undoStack[s.undoStack.length - 1];
      set({
        cameras: prev.cameras,
        screen: prev.screen,
        coverage: evaluateRoomCoverage(prev.cameras, prev.screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: s.undoStack.slice(0, -1),
      });
    },

    resetPlanner: () => {
      const cams = createDefaultVirtualCameras();
      const screen = createDefaultPrivacyScreen();
      set({
        selectedCameraId: "V1",
        cameras: cams,
        screen,
        coverage: evaluateRoomCoverage(cams, screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [],
      });
    },

    resetSession: () => {
      const nowMs = typeof performance !== "undefined" ? performance.now() : 0;
      engine.reset(nowMs);
      const live = readLiveState(nowMs, Date.now());
      const cams = createDefaultVirtualCameras();
      const screen = createDefaultPrivacyScreen();
      set({
        version: 0,
        isOpen: false,
        activeTab: "signal",
        focusedSeatId: "A4",
        seatFilter: "all",
        show3DOverlay: false,
        ...live,
        demoActive: false,
        demoPlaying: false,
        selectedCameraId: "V1",
        cameras: cams,
        screen,
        coverage: evaluateRoomCoverage(cams, screen),
        recommendation: null,
        previewingRecommendation: false,
        undoStack: [],
      });
    },
  };
});
