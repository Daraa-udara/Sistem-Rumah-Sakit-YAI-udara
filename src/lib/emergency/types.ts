import type { SeatStatus, SourceMode, WardZone } from "@/lib/types";

export type EmergencyViewMode = "normal" | "expanded" | "minimized";

export type EmergencyEpisodePhase =
  | "critical_active"
  | "dispatched"
  | "ceased_unverified"
  | "task_completed"
  | "retired";

export type EmergencyClockBasis =
  | "live_monotonic"
  | "observed_here"
  | "sim_clock"
  | "restored_unknown"
  | "demo_clock";

export type EmergencyDispatchTxState =
  | "idle"
  | "sending"
  | "recorded"
  | "unconfirmed"
  | "failed";

export interface EmergencyMetricSnapshot {
  ear: number | null;
  headTiltDeg: number | null;
  painScore: number | null;
  eyesClosedSec: number | null;
  capturedAtWallMs: number | null;
  staleOrUnavailable: boolean;
}

export interface EmergencyMilestone {
  id: string;
  kind: "alert_observed" | "acknowledged_here" | "dispatch_recorded" | "task_completed" | "alert_ceased";
  label: string;
  /** Elapsed ms from onset anchor if known, else null. */
  elapsedMs: number | null;
  wallMs: number | null;
  timestampUnknown?: boolean;
  detail?: string;
}

export interface EmergencyEpisode {
  /** Unique immutable token bound to dispatch actions: `${sessionGen}:${seatId}:${seq}` */
  episodeToken: string;
  sessionGeneration: number;
  seatId: string;
  seatLabel: string;
  zone: WardZone;
  zoneLabel: string;
  patientCode: string | null;
  /** Source established from ward snapshot (never fabricated). */
  sourceLabel: string;
  sourceVerified: boolean;
  phase: EmergencyEpisodePhase;
  /** True if seat was already CRITICAL_FAINT on load/hydration/reset (no auto takeover). */
  preexistingOnLoad: boolean;
  /** Unread cue for secondary critical incidents until operator focuses them. */
  unread: boolean;

  /** Trigger / event correlation. */
  triggerEventId: string | null;
  triggerDetail: string;
  currentWardStatus: SeatStatus;

  /** Distinct timing anchors (never mix wall, monotonic, and sim clocks!). */
  clockBasis: EmergencyClockBasis;
  onsetMonotonicMs: number | null;
  onsetWallMs: number | null;
  onsetSimClockMs: number | null;
  /** Last known sim clock when sim paused so elapsed time NEVER extrapolates through pause. */
  lastKnownSimClockMs: number | null;

  /** Frozen At-Alert vs Latest observations. */
  atAlertMetrics: EmergencyMetricSnapshot;
  latestMetrics: EmergencyMetricSnapshot;

  /** Optional local-only acknowledgement (NEVER mutes audio or mutates ward store!). */
  acknowledgedLocally: boolean;
  acknowledgedAtMs: number | null;
  acknowledgedAtWallMs: number | null;

  /** Dispatch & follow-up correlation. */
  dispatchTxState: EmergencyDispatchTxState;
  dispatchError: string | null;
  dispatchedAtMonotonicMs: number | null;
  dispatchedAtSimClockMs: number | null;
  dispatchedAtWallMs: number | null;
  /** Frozen measured alert-to-dispatch interval in ms (null if onset unknown). */
  alertToDispatchMs: number | null;
  /** Store's rounded/clamped `responseSec` shown separately as Recorded response. */
  recordedStoreResponseSec: number | null;
  assignedNurseName: string | null;
  assignedNurseIsFallback: boolean;
  linkedTaskId: string | null;
  linkedDispatchEventId: string | null;
  taskCompleted: boolean;
  taskCompletedAtWallMs: number | null;

  milestones: EmergencyMilestone[];
  closedAtWallMs: number | null;
}

export interface EmergencyOtherAlertSeat {
  seatId: string;
  seatLabel: string;
  status: Extract<SeatStatus, "PAIN_DISTRESS" | "SLEEPING_WARNING">;
  patientCode: string;
  detail: string;
}

export interface EmergencyCameraCommand {
  seq: number;
  kind: "focus_seat" | "room_overview" | "restore_view";
  seatId?: string;
  immediate?: boolean;
}

export interface EmergencySavedCameraView {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  roofOpen: boolean;
}

export interface EmergencyReconcileInput {
  seats: {
    id: string;
    label: string;
    zone: WardZone;
    zoneLabel: string;
    patientCode: string;
    status: SeatStatus;
    alertStartedAt: number | null;
    statusSince: number;
    dispatchedNurse: string | null;
    aiTriageNote: string;
    sourceNode: "SIM_2D" | "DEMO_CCTV" | "LIVE_CAM" | "MOBILE_NODE";
    metrics: {
      ear: number;
      headTiltDeg: number;
      painScore: number;
      eyesClosedSec: number;
    };
  }[];
  events: {
    id: string;
    t: number;
    wall: number;
    seatId: string;
    kind: string;
    detail: string;
    responseSec?: number;
  }[];
  nurseTasks: {
    id: string;
    seatId: string;
    kind: string;
    createdAt: number;
    completed: boolean;
    responseSec?: number;
  }[];
  nurses: { name: string }[];
  source: SourceMode;
  simRunning: boolean;
  clock: number;
  nowMonoMs: number;
  nowWallMs: number;
  /** True on initial load, hydration, navigation return, or ward reset (no auto expansion!). */
  isBaselineSync?: boolean;
}

export interface EmergencyReducerState {
  sessionGeneration: number;
  nextEpisodeSeq: number;
  viewMode: EmergencyViewMode;
  focusedEpisodeToken: string | null;
  episodes: EmergencyEpisode[];
  recentClosed: EmergencyEpisode[];
  otherAlerts: EmergencyOtherAlertSeat[];
  /** Single announcement string emitted once per genuinely new critical episode (never per tick!). */
  lastAnnouncement: { id: string; text: string } | null;
  /** Whether a modal/gesture deferred auto-expansion into a non-disruptive alert strip. */
  expansionDeferred: boolean;
}
