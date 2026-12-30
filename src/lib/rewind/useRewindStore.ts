// Isolated client-only Zustand store for WatchGuard Rewind.
// Strictly separated from useWardStore: never persisted to localStorage/IndexedDB,
// never broadcast across tabs, never sent to Firebase/Gemini/analytics/URLs,
// and never writes back to ward state during playback.

import { create } from "zustand";
import { isRewindEnabled } from "./config";
import { RewindRecorder } from "./recorder";
import { getSyntheticExample } from "./fixtures";
import { stepRecordedSample } from "./timeline";
import type {
  RewindCameraPreset,
  RewindClockDomain,
  RewindExampleId,
  RewindIncident,
  RewindMarkerKind,
  RewindObservationInput,
  RewindSpeed,
} from "./types";
import type { SeatStatus } from "@/lib/types";

export interface RewindStoreState {
  /** Monotonic revision bumped whenever recorder incidents/samples change. */
  version: number;
  incidents: RewindIncident[];
  activeRecordingCount: number;
  retainedSampleCount: number;

  /** Player UI state (strictly read-only relative to the live ward). */
  isOpen: boolean;
  pickerOpen: boolean;
  viewMode: "single" | "compare";
  activeIncidentId: string | null;
  activeExampleId: RewindExampleId | null;
  playheadMs: number;
  playing: boolean;
  speed: RewindSpeed;
  showPoseOverlay: boolean;
  cameraPreset: RewindCameraPreset;
  /** Saved scroll Y before opening Rewind so closing restores position cleanly. */
  returnScrollY: number | null;
}

export interface RewindStoreActions {
  // Capture lifecycle (called only by narrow integration hooks when feature is enabled)
  initializeFromStartup: (seats: { id: string; label?: string; status: SeatStatus }[]) => void;
  recordObservation: (input: RewindObservationInput) => RewindIncident | null;
  recordInterventionMarker: (opts: {
    seatId: string;
    kind: Extract<RewindMarkerKind, "NURSE_DISPATCHED" | "WELLNESS_CHECKED" | "RESOLVED_SAFE">;
    label: string;
    timeMs: number;
    clockDomain: RewindClockDomain;
    wallMs?: number;
    correlatedEventId?: string;
    resultingStatus?: SeatStatus;
  }) => void;
  endSegment: (
    seatId: string,
    reason: "clear" | "source_change" | "discontinuity" | "rebind",
  ) => void;
  endAllSegments: (reason: "clear" | "source_change" | "discontinuity") => void;
  flushExpiredRecordings: (clockDomain: RewindClockDomain, currentTimeMs: number) => void;

  // Player controls (100% read-only; ZERO side effects on useWardStore)
  setPickerOpen: (open: boolean) => void;
  openIncident: (incidentId: string, scrollY?: number) => void;
  openExample: (exampleId: RewindExampleId, scrollY?: number) => void;
  openCompare: (scrollY?: number) => void;
  closePlayer: () => void;
  setPlayheadMs: (relMs: number) => void;
  stepSample: (direction: -1 | 1) => void;
  jumpToAlert: () => void;
  playFromStart: () => void;
  togglePlaying: () => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: RewindSpeed) => void;
  setShowPoseOverlay: (on: boolean) => void;
  setCameraPreset: (preset: RewindCameraPreset) => void;

  // Cleanup / Disposal
  clearReplays: () => void;
  resetSession: () => void;
}

export type RewindStore = RewindStoreState & RewindStoreActions;

const recorder = new RewindRecorder();

function snapshotRecorder() {
  return {
    incidents: recorder.getIncidents().map((inc) => ({
      ...inc,
      samples: [...inc.samples],
      markers: [...inc.markers],
    })),
    activeRecordingCount: recorder.getActiveRecordingCount(),
    retainedSampleCount: recorder.getRetainedSampleCount(),
  };
}

export function getActiveClipFromState(state: RewindStoreState): RewindIncident | null {
  if (state.viewMode === "compare") {
    return getSyntheticExample("a4_example");
  }
  if (state.activeExampleId) {
    return getSyntheticExample(state.activeExampleId);
  }
  if (state.activeIncidentId) {
    return state.incidents.find((inc) => inc.id === state.activeIncidentId) ?? null;
  }
  return null;
}

export const useRewindStore = create<RewindStore>((set, get) => ({
  version: 0,
  incidents: [],
  activeRecordingCount: 0,
  retainedSampleCount: 0,

  isOpen: false,
  pickerOpen: false,
  viewMode: "single",
  activeIncidentId: null,
  activeExampleId: null,
  playheadMs: 0,
  playing: false,
  speed: 1,
  showPoseOverlay: false,
  cameraPreset: "three_quarter",
  returnScrollY: null,

  initializeFromStartup: (seats) => {
    if (!isRewindEnabled()) return;
    recorder.initializeFromStartup(seats);
    set((s) => ({
      version: s.version + 1,
      ...snapshotRecorder(),
    }));
  },

  recordObservation: (input) => {
    if (!isRewindEnabled()) return null;
    const prevCount = recorder.getIncidents().length;
    const prevCollecting = recorder.getActiveRecordingCount();
    const created = recorder.recordObservation(input);
    const nextCollecting = recorder.getActiveRecordingCount();
    const curState = get();

    // Avoid unnecessary React updates when panel is closed and no new incident/collection change happened
    const activeClipBeingCollected =
      curState.isOpen &&
      curState.activeIncidentId !== null &&
      recorder.getIncidentById(curState.activeIncidentId)?.completionState === "collecting";

    if (
      created ||
      prevCount !== recorder.getIncidents().length ||
      prevCollecting !== nextCollecting ||
      activeClipBeingCollected
    ) {
      set((s) => ({
        version: s.version + 1,
        ...snapshotRecorder(),
      }));
    }
    return created;
  },

  recordInterventionMarker: (opts) => {
    if (!isRewindEnabled()) return;
    const attached = recorder.recordInterventionMarker(opts);
    if (attached) {
      set((s) => ({
        version: s.version + 1,
        ...snapshotRecorder(),
      }));
    }
  },

  endSegment: (seatId, reason) => {
    if (!isRewindEnabled()) return;
    recorder.endSegment(seatId, reason);
    set((s) => ({
      version: s.version + 1,
      ...snapshotRecorder(),
    }));
  },

  endAllSegments: (reason) => {
    if (!isRewindEnabled()) return;
    recorder.endAllSegments(reason);
    set((s) => ({
      version: s.version + 1,
      ...snapshotRecorder(),
    }));
  },

  flushExpiredRecordings: (clockDomain, currentTimeMs) => {
    if (!isRewindEnabled()) return;
    if (recorder.flushExpiredRecordings(clockDomain, currentTimeMs)) {
      set((s) => ({
        version: s.version + 1,
        ...snapshotRecorder(),
      }));
    }
  },

  setPickerOpen: (open) => set({ pickerOpen: open }),

  openIncident: (incidentId, scrollY) => {
    const found = recorder.getIncidentById(incidentId);
    // Open paused near the trigger (0 ms) as required
    const initialMs = found ? Math.max(found.startRelMs, Math.min(0, found.endRelMs)) : 0;
    set((s) => ({
      isOpen: true,
      pickerOpen: false,
      viewMode: "single",
      activeIncidentId: incidentId,
      activeExampleId: null,
      playheadMs: initialMs,
      playing: false,
      returnScrollY: s.isOpen ? s.returnScrollY : (scrollY ?? null),
    }));
  },

  openExample: (exampleId, scrollY) => {
    set((s) => ({
      isOpen: true,
      pickerOpen: false,
      viewMode: "single",
      activeIncidentId: null,
      activeExampleId: exampleId,
      playheadMs: 0,
      playing: false,
      returnScrollY: s.isOpen ? s.returnScrollY : (scrollY ?? null),
    }));
  },

  openCompare: (scrollY) => {
    set((s) => ({
      isOpen: true,
      pickerOpen: false,
      viewMode: "compare",
      activeIncidentId: null,
      activeExampleId: null,
      // Freeze both at the same relative instant (0s = A4 alert / B1 reference)
      playheadMs: 0,
      playing: false,
      returnScrollY: s.isOpen ? s.returnScrollY : (scrollY ?? null),
    }));
  },

  closePlayer: () =>
    set({
      isOpen: false,
      playing: false,
    }),

  setPlayheadMs: (relMs) => {
    const clip = getActiveClipFromState(get());
    if (!clip) {
      set({ playheadMs: relMs });
      return;
    }
    const clamped = Math.max(clip.startRelMs, Math.min(clip.endRelMs, Math.round(relMs)));
    set({ playheadMs: clamped });
  },

  stepSample: (direction) => {
    const s = get();
    const clip = getActiveClipFromState(s);
    if (!clip) return;
    const nextMs = stepRecordedSample(clip, s.playheadMs, direction);
    set({ playheadMs: nextMs, playing: false });
  },

  jumpToAlert: () => {
    const clip = getActiveClipFromState(get());
    if (!clip) return;
    const target = Math.max(clip.startRelMs, Math.min(clip.endRelMs, 0));
    set({ playheadMs: target, playing: false });
  },

  playFromStart: () => {
    const clip = getActiveClipFromState(get());
    if (!clip) return;
    set({ playheadMs: clip.startRelMs, playing: true });
  },

  togglePlaying: () => {
    const s = get();
    const clip = getActiveClipFromState(s);
    if (!clip) return;
    if (!s.playing && s.playheadMs >= clip.endRelMs) {
      set({ playheadMs: clip.startRelMs, playing: true });
    } else {
      set({ playing: !s.playing });
    }
  },

  setPlaying: (playing) => set({ playing }),
  setSpeed: (speed) => set({ speed }),
  setShowPoseOverlay: (showPoseOverlay) => set({ showPoseOverlay }),
  setCameraPreset: (cameraPreset) => set({ cameraPreset }),

  clearReplays: () => {
    recorder.clearAll();
    set((s) => ({
      version: s.version + 1,
      ...snapshotRecorder(),
      // If viewing a real captured clip that was cleared, close cleanly; keep synthetic examples usable
      activeIncidentId: null,
      playing: s.activeExampleId || s.viewMode === "compare" ? s.playing : false,
    }));
  },

  resetSession: () => {
    recorder.clearAll();
    set({
      version: 0,
      incidents: [],
      activeRecordingCount: 0,
      retainedSampleCount: 0,
      isOpen: false,
      pickerOpen: false,
      viewMode: "single",
      activeIncidentId: null,
      activeExampleId: null,
      playheadMs: 0,
      playing: false,
      speed: 1,
      showPoseOverlay: false,
      cameraPreset: "three_quarter",
      returnScrollY: null,
    });
  },
}));

/** Pure lookup helper for finding the exact captured incident for a given seat or event ID. */
export function findCapturedIncidentForSeat(
  incidents: readonly RewindIncident[],
  seatId: string,
  eventId?: string,
): RewindIncident | undefined {
  if (eventId) {
    const exact = incidents.find((inc) => inc.correlatedEventId === eventId);
    if (exact) return exact;
  }
  return incidents.find((inc) => inc.seatId === seatId);
}
