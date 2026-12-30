import { create } from "zustand";
import { ORACLE_SEAT_IDS } from "./config";
import { OracleSessionEngine } from "./engine";
import { ORACLE_EXAMPLE_DURATION_SEC } from "./fixtures";
import type {
  OracleEvidenceFocusKind,
  OracleLifecycleState,
  OracleObservationInput,
  OracleRangeMinutes,
  OracleSeatSnapshot,
  OracleSourceKind,
} from "./types";
import type { SeatStatus } from "@/lib/types";

/**
 * Isolated client-only Zustand store for Feature #03 — WatchGuard Oracle.
 *
 * Strict isolation guarantees:
 * - Zero localStorage / sessionStorage / IndexedDB persistence.
 * - Zero BroadcastChannel or Firebase writes.
 * - Zero mutations to useWardStore, wardEngine, clinical alerts, Rewind, or Guardian Vision.
 * - Keeps its own inspected seat, cursor, range, and synthetic example state.
 */

let nextGenerationSeq = 1;
const liveEngines = new Map<string, OracleSessionEngine>();

function createUnassignedEngine(seatId: string): OracleSessionEngine {
  const nowMono = typeof performance !== "undefined" ? performance.now() : 0;
  const nowWall = Date.now();
  return new OracleSessionEngine({
    sessionKey: `live:${seatId}:unassigned:${nextGenerationSeq}`,
    seatId,
    generationId: 0,
    sourceKind: "unassigned",
    sessionStartMs: nowMono,
    sessionStartWallMs: nowWall,
    lifecycle: "unassigned",
  });
}

function ensureLiveEngine(seatId: string): OracleSessionEngine {
  let eng = liveEngines.get(seatId);
  if (!eng) {
    eng = createUnassignedEngine(seatId);
    liveEngines.set(seatId, eng);
  }
  return eng;
}

function buildAllLiveSnapshots(
  rangeMinutes: OracleRangeMinutes,
  inspectedSeatId: string,
  liveCursorMs: number | null,
  nowMs?: number,
): Record<string, OracleSeatSnapshot> {
  const out: Record<string, OracleSeatSnapshot> = {};
  for (const seatId of ORACLE_SEAT_IDS) {
    const eng = ensureLiveEngine(seatId);
    out[seatId] = eng.buildSnapshot({
      rangeMinutes,
      cursorMs: seatId === inspectedSeatId ? liveCursorMs : null,
      nowMs,
    });
  }
  return out;
}

export interface OracleStoreState {
  /** Monotonic revision for reactive UI updates (throttled to <= 1 Hz for live charts). */
  version: number;
  isOpen: boolean;
  /** "live" observes actual bound session; "example" runs isolated A3/B1 synthetic stories. */
  mode: "live" | "example";
  /** Independent inspected seat — NEVER mutates useWardStore.selectedSeatId! */
  inspectedSeatId: string;
  /** Saved live seat before entering synthetic example so exiting restores it cleanly. */
  returnLiveSeatId: string;
  rangeMinutes: OracleRangeMinutes;
  /** Pinned historical cursor for live inspection (`null` = live latest). */
  liveCursorMs: number | null;
  /** Highlighted evidence item / window when operator clicks a summary sentence. */
  focusedEvidence: {
    id: string;
    kind: OracleEvidenceFocusKind;
    startSec?: number;
    endSec?: number;
  } | null;
  showEvidenceDrawer: boolean;

  /** Synthetic A3 / B1 story state (strictly isolated from live engines). */
  exampleCursorSec: number;
  examplePlaying: boolean;
  exampleCompareB1: boolean;
  exampleGapActive: boolean;

  /** Latest snapshots of all 8 live seats (never contains synthetic fixture data). */
  liveSnapshots: Record<string, OracleSeatSnapshot>;
  /** Total retained 1-second bins across all live seats (for perf telemetry). */
  totalRetainedBins: number;
}

export interface OracleStoreActions {
  // UI Controls (100% read-only relative to ward)
  openOracle: (opts?: { seatId?: string; openExample?: boolean }) => void;
  closeOracle: () => void;
  setInspectedSeat: (seatId: string) => void;
  setRangeMinutes: (range: OracleRangeMinutes) => void;
  setLiveCursorMs: (cursorMs: number | null) => void;
  jumpToLatest: () => void;
  setFocusedEvidence: (
    ev: {
      id: string;
      kind: OracleEvidenceFocusKind;
      startSec?: number;
      endSec?: number;
    } | null,
  ) => void;
  setShowEvidenceDrawer: (show: boolean) => void;

  // Synthetic A3 / B1 Example Controls
  enterA3Example: (opts?: { autoPlay?: boolean }) => void;
  exitExample: () => void;
  setExampleCursorSec: (sec: number) => void;
  setExamplePlaying: (playing: boolean) => void;
  restartExampleStory: () => void;
  setExampleCompareB1: (on: boolean) => void;
  toggleExampleGap: () => void;

  // Local Session Reset (resets ONLY Oracle memory for this seat; never clinical state!)
  startNewLocalObservation: (seatId: string) => void;

  // Internal Adapter Ingestion (called exclusively by oracleBridge)
  bindLiveSource: (params: {
    seatId: string;
    sourceKind: OracleSourceKind;
    sessionStartMs: number;
    sessionStartWallMs: number;
    lifecycle?: OracleLifecycleState;
  }) => number;
  unassignSeat: (seatId: string) => void;
  setSeatLifecycle: (seatId: string, generationId: number, lifecycle: OracleLifecycleState, nowMs: number) => void;
  ingestLiveObservation: (input: OracleObservationInput) => void;
  recordRemoteSnapshot: (seatId: string, nowMs: number, wallMs: number) => void;
  recordSimulationTransition: (seatId: string, status: SeatStatus, label: string, nowMs: number, wallMs: number) => void;
  recordAcceptedEvent: (seatId: string, eventId: string, label: string, status: SeatStatus | undefined, timeMs: number, wallMs: number) => void;
  handleIncompatibleThresholdChange: () => void;
  setDocumentHidden: (hidden: boolean, nowMs: number) => void;
  tickWatchdogAndRefresh: (nowMs: number) => void;
  resetAllSessions: () => void;
}

export type OracleStore = OracleStoreState & OracleStoreActions;

let lastUiRefreshMs = 0;

function computeTotalRetained(): number {
  let sum = 0;
  for (const eng of liveEngines.values()) sum += eng.getRetainedBinCount();
  return sum;
}

export const useOracleStore = create<OracleStore>((set, get) => ({
  version: 0,
  isOpen: false,
  mode: "live",
  inspectedSeatId: "A3",
  returnLiveSeatId: "A3",
  rangeMinutes: 10,
  liveCursorMs: null,
  focusedEvidence: null,
  showEvidenceDrawer: false,

  exampleCursorSec: ORACLE_EXAMPLE_DURATION_SEC,
  examplePlaying: false,
  exampleCompareB1: false,
  exampleGapActive: false,

  liveSnapshots: buildAllLiveSnapshots(10, "A3", null),
  totalRetainedBins: 0,

  openOracle(opts) {
    const cur = get();
    const targetSeat = opts?.seatId && ORACLE_SEAT_IDS.includes(opts.seatId as (typeof ORACLE_SEAT_IDS)[number])
      ? opts.seatId
      : cur.inspectedSeatId;
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (opts?.openExample) {
      set({
        isOpen: true,
        mode: "example",
        returnLiveSeatId: targetSeat,
        exampleCursorSec: ORACLE_EXAMPLE_DURATION_SEC,
        examplePlaying: false,
        exampleCompareB1: false,
        exampleGapActive: false,
        focusedEvidence: null,
        showEvidenceDrawer: false,
      });
      return;
    }
    set({
      isOpen: true,
      mode: "live",
      inspectedSeatId: targetSeat,
      liveCursorMs: null,
      focusedEvidence: null,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, targetSeat, null, nowMs),
      totalRetainedBins: computeTotalRetained(),
    });
  },

  closeOracle() {
    set({
      isOpen: false,
      examplePlaying: false,
      focusedEvidence: null,
    });
  },

  setInspectedSeat(seatId) {
    const cur = get();
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    set({
      mode: "live",
      inspectedSeatId: seatId,
      liveCursorMs: null,
      focusedEvidence: null,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, seatId, null, nowMs),
    });
  },

  setRangeMinutes(range) {
    const cur = get();
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    set({
      rangeMinutes: range,
      liveSnapshots: buildAllLiveSnapshots(range, cur.inspectedSeatId, cur.liveCursorMs, nowMs),
    });
  },

  setLiveCursorMs(cursorMs) {
    const cur = get();
    const eng = ensureLiveEngine(cur.inspectedSeatId);
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    const nextSnap = eng.buildSnapshot({
      rangeMinutes: cur.rangeMinutes,
      cursorMs,
      nowMs,
    });
    set({
      liveCursorMs: nextSnap.isViewingHistory ? nextSnap.cursorMs : null,
      liveSnapshots: {
        ...cur.liveSnapshots,
        [cur.inspectedSeatId]: nextSnap,
      },
    });
  },

  jumpToLatest() {
    const cur = get();
    const eng = ensureLiveEngine(cur.inspectedSeatId);
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    set({
      liveCursorMs: null,
      liveSnapshots: {
        ...cur.liveSnapshots,
        [cur.inspectedSeatId]: eng.buildSnapshot({
          rangeMinutes: cur.rangeMinutes,
          cursorMs: null,
          nowMs,
        }),
      },
    });
  },

  setFocusedEvidence(ev) {
    set({
      focusedEvidence: ev,
      showEvidenceDrawer: ev !== null ? true : get().showEvidenceDrawer,
    });
  },

  setShowEvidenceDrawer(show) {
    set({ showEvidenceDrawer: show });
  },

  enterA3Example(opts) {
    const cur = get();
    const autoPlay = Boolean(opts?.autoPlay);
    set({
      isOpen: true,
      mode: "example",
      returnLiveSeatId: cur.mode === "live" ? cur.inspectedSeatId : cur.returnLiveSeatId,
      rangeMinutes: 10,
      exampleCursorSec: autoPlay ? 0 : ORACLE_EXAMPLE_DURATION_SEC,
      examplePlaying: autoPlay,
      exampleCompareB1: false,
      exampleGapActive: false,
      focusedEvidence: null,
      showEvidenceDrawer: false,
    });
  },

  exitExample() {
    const cur = get();
    const restoreSeat = cur.returnLiveSeatId || "A3";
    const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
    set({
      mode: "live",
      inspectedSeatId: restoreSeat,
      liveCursorMs: null,
      examplePlaying: false,
      exampleCompareB1: false,
      exampleGapActive: false,
      focusedEvidence: null,
      showEvidenceDrawer: false,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, restoreSeat, null, nowMs),
    });
  },

  setExampleCursorSec(sec) {
    const clamped = Math.max(0, Math.min(ORACLE_EXAMPLE_DURATION_SEC, Math.round(sec)));
    set({ exampleCursorSec: clamped });
  },

  setExamplePlaying(playing) {
    const cur = get();
    if (playing && cur.exampleCursorSec >= ORACLE_EXAMPLE_DURATION_SEC) {
      set({ exampleCursorSec: 0, examplePlaying: true });
    } else {
      set({ examplePlaying: playing });
    }
  },

  restartExampleStory() {
    set({
      exampleCursorSec: 0,
      examplePlaying: true,
      focusedEvidence: null,
    });
  },

  setExampleCompareB1(on) {
    set({ exampleCompareB1: on });
  },

  toggleExampleGap() {
    set((s) => ({ exampleGapActive: !s.exampleGapActive }));
  },

  startNewLocalObservation(seatId) {
    const cur = get();
    const existing = liveEngines.get(seatId);
    const nowMono = typeof performance !== "undefined" ? performance.now() : Date.now();
    const nowWall = Date.now();
    if (existing && existing.sourceKind !== "unassigned") {
      // Preserve the active source kind & generation ID so incoming callbacks continue seamlessly
      // into a fresh clean reference & empty history!
      const fresh = new OracleSessionEngine({
        sessionKey: `live:${seatId}:manual-reset:${Date.now()}`,
        seatId,
        generationId: existing.generationId,
        sourceKind: existing.sourceKind,
        sessionStartMs: existing.sourceKind === "demo_clip" || existing.sourceKind === "uploaded_file"
          ? existing.buildSnapshot().latestObservedMs
          : nowMono,
        sessionStartWallMs: nowWall,
        lifecycle: existing.getLifecycle(),
      });
      liveEngines.set(seatId, fresh);
    } else {
      liveEngines.set(seatId, createUnassignedEngine(seatId));
    }
    set({
      version: cur.version + 1,
      liveCursorMs: null,
      focusedEvidence: null,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, null, nowMono),
      totalRetainedBins: computeTotalRetained(),
    });
  },

  bindLiveSource({ seatId, sourceKind, sessionStartMs, sessionStartWallMs, lifecycle }) {
    const gen = ++nextGenerationSeq;
    const eng = new OracleSessionEngine({
      sessionKey: `live:${seatId}:${sourceKind}:${gen}`,
      seatId,
      generationId: gen,
      sourceKind,
      sessionStartMs,
      sessionStartWallMs,
      lifecycle: lifecycle ?? "active",
    });
    liveEngines.set(seatId, eng);
    const cur = get();
    set({
      version: cur.version + 1,
      liveCursorMs: cur.inspectedSeatId === seatId ? null : cur.liveCursorMs,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.inspectedSeatId === seatId ? null : cur.liveCursorMs, sessionStartMs),
      totalRetainedBins: computeTotalRetained(),
    });
    return gen;
  },

  unassignSeat(seatId) {
    liveEngines.set(seatId, createUnassignedEngine(seatId));
    const cur = get();
    set({
      version: cur.version + 1,
      liveCursorMs: cur.inspectedSeatId === seatId ? null : cur.liveCursorMs,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.inspectedSeatId === seatId ? null : cur.liveCursorMs),
      totalRetainedBins: computeTotalRetained(),
    });
  },

  setSeatLifecycle(seatId, generationId, lifecycle, nowMs) {
    const eng = liveEngines.get(seatId);
    if (!eng || eng.generationId !== generationId) return;
    eng.setLifecycle(lifecycle, nowMs);
    const cur = get();
    set({
      version: cur.version + 1,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.liveCursorMs, nowMs),
    });
  },

  ingestLiveObservation(input) {
    const eng = liveEngines.get(input.seatId);
    if (!eng || eng.generationId !== input.generationId) return;
    eng.ingestObservation(input);
    // NOTE: Zero per-frame React state updates here! Live UI refreshes at most 1 Hz via watchdog/refresh tick.
  },

  recordRemoteSnapshot(seatId, nowMs, wallMs) {
    const existing = liveEngines.get(seatId);
    // Do not overwrite an active local optical binding with remote telemetry
    if (
      existing &&
      (existing.sourceKind === "webcam" ||
        existing.sourceKind === "screen_share" ||
        existing.sourceKind === "demo_clip" ||
        existing.sourceKind === "uploaded_file")
    ) {
      return;
    }
    if (!existing || existing.sourceKind !== "remote_telemetry") {
      const gen = ++nextGenerationSeq;
      liveEngines.set(
        seatId,
        new OracleSessionEngine({
          sessionKey: `live:${seatId}:remote:${gen}`,
          seatId,
          generationId: gen,
          sourceKind: "remote_telemetry",
          sessionStartMs: nowMs,
          sessionStartWallMs: wallMs,
          lifecycle: "active",
        }),
      );
      const cur = get();
      set({
        version: cur.version + 1,
        liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.liveCursorMs, nowMs),
      });
    }
  },

  recordSimulationTransition(seatId, status, label, nowMs, wallMs) {
    let eng = liveEngines.get(seatId);
    if (
      eng &&
      (eng.sourceKind === "webcam" ||
        eng.sourceKind === "screen_share" ||
        eng.sourceKind === "demo_clip" ||
        eng.sourceKind === "uploaded_file")
    ) {
      return;
    }
    if (!eng || eng.sourceKind !== "simulation") {
      const gen = ++nextGenerationSeq;
      eng = new OracleSessionEngine({
        sessionKey: `live:${seatId}:sim:${gen}`,
        seatId,
        generationId: gen,
        sourceKind: "simulation",
        sessionStartMs: nowMs,
        sessionStartWallMs: wallMs,
        lifecycle: "active",
      });
      liveEngines.set(seatId, eng);
    }
    eng.recordScenarioTransition({ timeMs: nowMs, wallMs, status, label });
    const cur = get();
    set({
      version: cur.version + 1,
      liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.liveCursorMs, nowMs),
    });
  },

  recordAcceptedEvent(seatId, eventId, label, status, timeMs, wallMs) {
    const eng = liveEngines.get(seatId);
    if (!eng || eng.sourceKind === "unassigned") return;
    eng.recordAcceptedClinicalEvent({ eventId, label, status, timeMs, wallMs });
  },

  handleIncompatibleThresholdChange() {
    // Analyzer setting change invalidates comparisons on active optical feeds -> start clean
    const nowMono = typeof performance !== "undefined" ? performance.now() : Date.now();
    const nowWall = Date.now();
    let changed = false;
    for (const [seatId, eng] of liveEngines.entries()) {
      if (
        eng.sourceKind === "webcam" ||
        eng.sourceKind === "screen_share" ||
        eng.sourceKind === "demo_clip" ||
        eng.sourceKind === "uploaded_file"
      ) {
        liveEngines.set(
          seatId,
          new OracleSessionEngine({
            sessionKey: `live:${seatId}:threshold-reset:${Date.now()}`,
            seatId,
            generationId: eng.generationId,
            sourceKind: eng.sourceKind,
            sessionStartMs: eng.sourceKind === "demo_clip" || eng.sourceKind === "uploaded_file"
              ? eng.buildSnapshot().latestObservedMs
              : nowMono,
            sessionStartWallMs: nowWall,
            lifecycle: eng.getLifecycle(),
          }),
        );
        changed = true;
      }
    }
    if (changed) {
      const cur = get();
      set({
        version: cur.version + 1,
        liveCursorMs: null,
        liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, null, nowMono),
        totalRetainedBins: computeTotalRetained(),
      });
    }
  },

  setDocumentHidden(hidden, nowMs) {
    let anyChanged = false;
    for (const eng of liveEngines.values()) {
      if (
        eng.sourceKind === "webcam" ||
        eng.sourceKind === "screen_share" ||
        eng.sourceKind === "demo_clip" ||
        eng.sourceKind === "uploaded_file"
      ) {
        if (hidden && eng.getLifecycle() === "active") {
          eng.setLifecycle("suspended_hidden", nowMs);
          anyChanged = true;
        } else if (!hidden && eng.getLifecycle() === "suspended_hidden") {
          eng.setLifecycle("active", nowMs);
          anyChanged = true;
        }
      }
    }
    if (anyChanged) {
      const cur = get();
      set({
        version: cur.version + 1,
        liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.liveCursorMs, nowMs),
      });
    }
  },

  tickWatchdogAndRefresh(nowMs) {
    let stateChanged = false;
    let hasActiveOptical = false;
    for (const eng of liveEngines.values()) {
      if (
        eng.sourceKind === "webcam" ||
        eng.sourceKind === "screen_share" ||
        eng.sourceKind === "demo_clip" ||
        eng.sourceKind === "uploaded_file"
      ) {
        hasActiveOptical = true;
        if (eng.tickWatchdog(nowMs)) stateChanged = true;
      }
    }
    const cur = get();
    // Refresh live snapshots at most 1 Hz when panel is open OR an interruption transitioned OR active optical feed exists
    const shouldRefreshUi =
      stateChanged ||
      (nowMs - lastUiRefreshMs >= 1000 && (hasActiveOptical || cur.isOpen));
    if (shouldRefreshUi) {
      lastUiRefreshMs = nowMs;
      set({
        version: cur.version + 1,
        liveSnapshots: buildAllLiveSnapshots(cur.rangeMinutes, cur.inspectedSeatId, cur.liveCursorMs, nowMs),
        totalRetainedBins: computeTotalRetained(),
      });
    }
  },

  resetAllSessions() {
    liveEngines.clear();
    for (const seatId of ORACLE_SEAT_IDS) {
      liveEngines.set(seatId, createUnassignedEngine(seatId));
    }
    set({
      version: get().version + 1,
      liveCursorMs: null,
      focusedEvidence: null,
      examplePlaying: false,
      liveSnapshots: buildAllLiveSnapshots(get().rangeMinutes, get().inspectedSeatId, null),
      totalRetainedBins: 0,
    });
  },
}));
