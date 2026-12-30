import type { SandboxCameraId, SandboxPlanId, SandboxSeatId } from "./config";

export type SandboxIncidentKind = "code_blue" | "pain" | "sleep";
export type SandboxObservationMode = "assisted" | "manual";
export type SandboxAssignmentPolicy = "severity_first" | "fifo";
export type SandboxAnchorId = SandboxSeatId | "X1" | "X2";

export interface SandboxParticipantSpec {
  id: string; // e.g. P001
  arrivalSec: number;
  routineStaySec: number;
}

export interface SandboxIncidentSpec {
  id: string; // e.g. E001
  participantId: string;
  kind: SandboxIncidentKind;
  onsetSec: number;
  /** Informational label for schedule preview (actual seat is determined at runtime by FIFO fill). */
  expectedInitialSeat?: SandboxSeatId;
}

export interface SandboxSharedAssumptions {
  horizonSec: number;
  travelSpeedUnitsPerSec: number;
  onSceneSec: Record<SandboxIncidentKind, number>;
  bayServiceSec: number;
  codeBlueTargetSec: number;
}

export interface SandboxWorkload {
  id: string;
  name: string;
  isFixedFixture: boolean;
  fixtureVersion?: string;
  seed: number;
  arrivalPattern: "burst" | "staggered";
  participants: SandboxParticipantSpec[];
  incidents: SandboxIncidentSpec[];
  assumptions: SandboxSharedAssumptions;
}

export interface SandboxCameraOutage {
  id: string;
  cameraId: SandboxCameraId;
  /** Start-inclusive, end-exclusive outage interval [startSec, endSec). */
  startSec: number;
  endSec: number;
}

export interface SandboxCameraConfig {
  id: SandboxCameraId;
  enabled: boolean;
}

/** Maps each logical seat ID (A1..B4) to a validated physical room anchor ID. */
export type SandboxSeatPlacementMap = Record<SandboxSeatId, SandboxAnchorId>;

export interface SandboxPlanConfig {
  id: SandboxPlanId;
  name: string;
  nurses: number;
  doctorBays: number;
  observationMode: SandboxObservationMode;
  assistedNoticeSec: number;
  manualNoticeSec: number;
  assignmentPolicy: SandboxAssignmentPolicy;
  cameras: Record<SandboxCameraId, SandboxCameraConfig>;
  outages: SandboxCameraOutage[];
  layout: SandboxSeatPlacementMap;
}

export interface SandboxRouteGeometry {
  anchorId: SandboxAnchorId;
  points: readonly (readonly [number, number, number])[];
  outboundLengthUnits: number;
  travelSec: number;
}

export type SandboxEventType =
  | "arrival"
  | "seated"
  | "routine_departure"
  | "incident_onset"
  | "camera_outage_start"
  | "camera_outage_end"
  | "incident_noticed"
  | "nurse_assigned"
  | "nurse_arrived"
  | "on_scene_complete"
  | "nurse_returned"
  | "bay_admitted"
  | "bay_complete";

export interface SandboxLogEntry {
  seq: number;
  tSec: number;
  type: SandboxEventType;
  participantId?: string;
  eventId?: string;
  seatId?: SandboxSeatId;
  nurseIndex?: number; // 1-based N1..N6
  bayIndex?: number; // 1-based Bay 1..Bay 4
  detail: string;
}

export interface SandboxNurseInterval {
  nurseIndex: number; // 1-based
  eventId: string;
  participantId: string;
  kind: SandboxIncidentKind;
  locationLabel: string;
  anchorId: SandboxAnchorId | "INTAKE";
  assignedSec: number;
  arrivedSec: number;
  onSceneEndSec: number;
  returnedSec: number;
}

export interface SandboxIncidentOutcome {
  eventId: string;
  participantId: string;
  kind: SandboxIncidentKind;
  onsetSec: number;
  seatAtOnset: SandboxSeatId | null;
  locationAtAssignment: SandboxSeatId | "INTAKE" | null;
  anchorAtAssignment: SandboxAnchorId | "INTAKE" | null;
  noticedSec: number | null;
  noticeMethod: "assisted" | "manual" | null;
  assignedSec: number | null;
  nurseIndex: number | null;
  arrivedSec: number | null;
  onSceneEndSec: number | null;
  bayAdmittedSec: number | null;
  bayIndex: number | null;
  bayEndSec: number | null;
  /** Exact derived breakdown in seconds (null if not yet reached by horizon). */
  noticeLagSec: number | null;
  assignmentWaitSec: number | null;
  outboundTravelSec: number | null;
  onsetToArrivalSec: number | null;
  bayWaitSec: number | null;
  /** Code Blue target evaluation: "met" | "missed" | "pending" | null (non-Code Blue). */
  codeBlueTargetStatus: "met" | "missed" | "pending" | null;
}

export interface SandboxQueueSeriesPoint {
  tSec: number;
  intakeQueue: number;
  awaitingNurse: number;
  awaitingBay: number;
  nursesBusy: number;
  baysOccupied: number;
}

export interface SandboxSnapshotParticipant {
  participantId: string;
  location: "not_arrived" | "intake" | "seated" | "intake_response" | "in_bay" | "departed";
  seatId: SandboxSeatId | null;
  bayIndex: number | null;
  incidentId: string | null;
  incidentKind: SandboxIncidentKind | null;
  incidentStage:
    | "none"
    | "unnoticed"
    | "awaiting_nurse"
    | "nurse_en_route"
    | "on_scene"
    | "awaiting_bay"
    | "in_bay"
    | "completed";
  bayQueuePosition: number | null;
}

export interface SandboxNurseTokenState {
  nurseIndex: number;
  status: "idle" | "outbound" | "on_scene" | "returning";
  eventId: string | null;
  seatOrIntake: string | null;
  x: number;
  z: number;
  freeAtSec: number | null;
}

export interface SandboxPlaybackSnapshot {
  tSec: number;
  seatedBySeatId: Partial<Record<SandboxSeatId, SandboxSnapshotParticipant>>;
  intakeQueueIds: string[];
  intakeResponseIds: string[];
  awaitingNurseEventIds: string[];
  awaitingBayEventIds: string[];
  bays: (SandboxSnapshotParticipant | null)[];
  nurses: SandboxNurseTokenState[];
  departedCount: number;
  activeOutageCameras: SandboxCameraId[];
}

export interface SandboxPlanMetrics {
  horizonSec: number;
  initialOccupiedSeats: number;
  initialIntakeOverflow: number;
  codeBlueCount: number;
  codeBlueReachedCount: number;
  codeBlueMeanResponseSec: number | null;
  codeBlueMaxResponseSec: number | null;
  codeBlueMetTarget: number;
  codeBlueMissedTarget: number;
  codeBluePendingTarget: number;
  codeBlueTargetRatePct: number | null;
  painMeanResponseSec: number | null;
  painMaxResponseSec: number | null;
  painReachedCount: number;
  sleepMeanResponseSec: number | null;
  sleepMaxResponseSec: number | null;
  sleepReachedCount: number;
  longestCompletedBayWaitSec: number | null;
  longestCurrentPendingBayWaitSec: number | null;
  lastBayServiceEndSec: number | null;
  allDepartedSec: number | null;
  totalNurseBusySec: number;
  availableNurseSec: number;
  nurseUtilizationPct: number;
  totalBayBusySec: number;
  availableBaySec: number;
  bayUtilizationPct: number;
  peakIntakeQueue: number;
  meanIntakeQueue: number;
  peakAwaitingNurse: number;
  meanAwaitingNurse: number;
  peakAwaitingBay: number;
  meanAwaitingBay: number;
  unfinishedCounts: {
    inIntake: number;
    awaitingNurse: number;
    inOnSceneOrTravel: number;
    awaitingBay: number;
    inBay: number;
  };
}

export interface SandboxPlanResult {
  planId: SandboxPlanId;
  planName: string;
  workloadId: string;
  modelVersion: string;
  /** Frozen copy of plan config used for this exact run. */
  frozenPlan: SandboxPlanConfig;
  incidents: SandboxIncidentOutcome[];
  nurseIntervals: SandboxNurseInterval[];
  eventLog: SandboxLogEntry[];
  queueSeries: SandboxQueueSeriesPoint[];
  metrics: SandboxPlanMetrics;
  conservationVerified: boolean;
}

export interface SandboxWaitExplanation {
  eventId: string;
  participantId: string;
  seatLabel: string;
  kind: SandboxIncidentKind;
  summary: string;
  formulaBreakdown: string;
  busyNursesAtNotice: {
    nurseIndex: number;
    eventId: string;
    locationLabel: string;
    freeAtSec: number;
  }[];
  bayHoldersAtReady: {
    bayIndex: number;
    eventId: string;
    seatLabel: string;
    freeAtSec: number;
  }[];
}
