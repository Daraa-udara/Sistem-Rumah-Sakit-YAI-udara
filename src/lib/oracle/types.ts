import type { SeatStatus } from "@/lib/types";

export type OracleSourceKind =
  | "unassigned"
  | "webcam"
  | "screen_share"
  | "demo_clip"
  | "uploaded_file"
  | "simulation"
  | "remote_telemetry"
  | "synthetic_fallback"
  | "synthetic_example";

export type OracleLifecycleState =
  | "unassigned"
  | "active"
  | "paused"
  | "interrupted"
  | "suspended_hidden"
  | "stopped";

export type OracleTimeDomain = "monotonic" | "media" | "synthetic";

export type OracleRangeMinutes = 2 | 5 | 10;

export type OracleMetricKey = "facial" | "roll" | "eyes";

export type OracleGestureZone = "CHEST" | "HEAD";

export type OracleSeatOverviewState =
  | "unassigned"
  | "telemetry_only"
  | "simulation_only"
  | "collecting"
  | "comparison_available"
  | "signal_interrupted"
  | "paused";

export type OracleWindowStatus =
  | "ready"
  | "building_reference"
  | "collecting_comparison"
  | "insufficient_evidence"
  | "unavailable_expired";

export type OracleSustainedDirection =
  | "rising_3m"
  | "falling_3m"
  | "steady_or_mixed"
  | "insufficient";

export interface OracleObservationInput {
  seatId: string;
  generationId: number;
  /** Session-relative or clock timestamp in milliseconds (monotonic for live, media*1000 for clips, injectable for fixtures). */
  timeMs: number;
  /** Wall-clock timestamp for human display only (never used for duration math). */
  wallMs: number;
  /** Distinct frame key or media time; duplicates within same quarter do not get double weight. */
  frameId?: number;
  /** Fresh face detector actually ran on this frame. */
  faceRan: boolean;
  faceDetected: boolean;
  /** Valid blendshapes present (required for facial expression index). */
  hasFaceBlendshapes: boolean;
  /** Facial expression index (0-100 pts) derived from actual blendshapes. */
  facialIndex?: number | null;
  /** Valid outer eye landmarks present (required for roll & eye closure). */
  hasValidEyeLandmarks: boolean;
  /** Absolute lateral head roll in degrees. */
  headRollDeg?: number | null;
  /** Fresh binary eye closure state from visualMeta.isEyesClosed. */
  isEyesClosed?: boolean | null;
  /** Existing phone-use lookdown guard boolean. */
  isPhoneLookdownGuard?: boolean | null;
  /** Fresh pose detector actually ran on this tick (false on reused alternating ticks!). */
  poseRan: boolean;
  /** Fresh pose landmarks valid for upper body. */
  poseDetected: boolean;
  /** Existing severe slump boolean when supported by fresh pose. */
  severeBodySlump?: boolean | null;
  /** Fresh gesture flag (`chestClutchDetected`). */
  gestureDetected?: boolean | null;
  /** Observed wrist zones (`CHEST` / `HEAD`) when gestureDetected is true. */
  gestureZones?: readonly OracleGestureZone[];
  /** Fresh luminance sample (never cached startup default). */
  luminanceFresh?: boolean;
  luminancePct?: number | null;
  /** Optional clinical status/event id ONLY when accepted by wardEngine. */
  acceptedEventId?: string;
  acceptedEventLabel?: string;
  acceptedStatus?: SeatStatus;
}

export interface OracleQuarterSummary {
  quarterIndex: number;
  /** Half-open [startMs, endMs). */
  startMs: number;
  endMs: number;
  facialValue: number | null;
  facialValid: boolean;
  rollValue: number | null;
  rollValid: boolean;
  eyesClosed: boolean | null;
  eyesValid: boolean;
  phoneGuard: boolean | null;
  phoneGuardValid: boolean;
  slump: boolean | null;
  poseValid: boolean;
  gestureActive: boolean | null;
  gestureValid: boolean;
  gestureZones: OracleGestureZone[];
  lowLight: boolean;
  luminanceKnown: boolean;
}

export interface OracleSecondBin {
  /** Integer second offset from sessionStartMs: covers [secIndex*1000, (secIndex+1)*1000). */
  secIndex: number;
  startMs: number;
  endMs: number;
  wallMs: number;
  /** Facial expression index: complete only when all 4 quarters are valid & not low-light excluded. */
  facialComplete: boolean;
  facialPartialCount: number;
  facialMedian: number | null;
  /** Lateral head roll in degrees. */
  rollComplete: boolean;
  rollPartialCount: number;
  rollMedian: number | null;
  /** Eye closure within complete eye seconds (closedQuarters * 0.25s). */
  eyesComplete: boolean;
  eyesPartialCount: number;
  eyesClosedSec: number;
  /** Pose validity count (0..4). */
  poseValidCount: number;
  slumpActive: boolean;
  /** Phone-lookdown guard active in >= 1 valid quarter of this second. */
  phoneGuardActive: boolean;
  /** Any low-light excluded quarter in this second. */
  lowLightExcluded: boolean;
  /** Whether lighting quality was freshly measured during this second. */
  luminanceKnown: boolean;
  /** Whether operator paused during this second (distinct from stream interruption). */
  operatorPaused: boolean;
}

export interface OracleGestureEpisode {
  id: string;
  onsetMs: number;
  onsetSecIndex: number;
  confirmationMs: number;
  confirmationSecIndex: number;
  endMs: number;
  endSecIndex: number;
  zones: OracleGestureZone[];
  /** True if observation paused/interrupted before a real 4-quarter release was observed. */
  continuationUncertain: boolean;
  /** True if episode is still active (unreleased) at the latest observed time. */
  active: boolean;
  /** Peak facial expression index observed during this episode (context only). */
  peakFacialIndex: number | null;
}

export interface OracleEyeClosureEpisode {
  id: string;
  startMs: number;
  endMs: number;
  durationSec: number;
  /** True if interrupted by a missing interval or clipped by a window boundary. */
  incomplete: boolean;
}

export interface OracleClinicalEventMarker {
  id: string;
  eventId: string;
  timeMs: number;
  secIndex: number;
  wallMs: number;
  label: string;
  status?: SeatStatus;
}

export interface OracleScenarioTransition {
  id: string;
  timeMs: number;
  wallMs: number;
  status: SeatStatus;
  label: string;
}

export interface OracleFrozenReference {
  metric: OracleMetricKey;
  startSecIndex: number;
  endSecIndex: number;
  startMs: number;
  endMs: number;
  startWallMs: number;
  endWallMs: number;
  validSeconds: number;
  windowSeconds: number;
  /** Median for facial/roll; total observed closed seconds for eyes. */
  value: number;
  /** Proportion closed (0..1) for eyes; null for facial/roll. */
  proportion: number | null;
  /** True if lighting quality was unknown for any valid second in this window. */
  lightingUnknown: boolean;
}

export interface OracleMetricComparison {
  metric: OracleMetricKey;
  label: string;
  unit: string;
  status: OracleWindowStatus;
  reference: OracleFrozenReference | null;
  latestWindow: {
    startSecIndex: number;
    endSecIndex: number;
    startMs: number;
    endMs: number;
    validSeconds: number;
    windowSeconds: number;
    value: number | null;
    proportion: number | null;
    lightingUnknown: boolean;
  } | null;
  /** Signed delta (`latest - reference`) when status === "ready". For eyes with unequal denominators, percentage points! */
  delta: number | null;
  /** Unit for delta ("pts", "°", "s", or "pp" for unequal-coverage eye proportion). */
  deltaUnit: string;
  /** True when eye closure denominators differ and proportion comparison is used. */
  usedProportionComparison: boolean;
  sustainedDirection: OracleSustainedDirection;
  /** Optional 3-window medians `[m1, m2, m3]` when sustainedDirection !== "insufficient". */
  threeMinuteMedians: [number, number, number] | null;
  reasonText: string;
}

export type OracleEvidenceFocusKind =
  | "facial_comparison"
  | "roll_comparison"
  | "eyes_comparison"
  | "gestures"
  | "phone_guard"
  | "tracking_gap"
  | "all";

export interface OracleEvidenceLink {
  id: string;
  kind: OracleEvidenceFocusKind;
  sentence: string;
  metricLabel: string;
  periodLabel: string;
  coverageLabel: string;
  calculationNote: string;
  focusStartSec?: number;
  focusEndSec?: number;
  episodeIds?: string[];
}

export interface OracleSeatSnapshot {
  sessionKey: string;
  seatId: string;
  generationId: number;
  sourceKind: OracleSourceKind;
  sourceLabel: string;
  isPlayback: boolean;
  isSynthetic: boolean;
  timeDomain: OracleTimeDomain;
  lifecycle: OracleLifecycleState;
  overviewState: OracleSeatOverviewState;
  sessionStartMs: number;
  sessionStartWallMs: number;
  /** Latest session-relative timestamp evaluated (either live latest or historical cursor). */
  cursorMs: number;
  cursorSecIndex: number;
  latestObservedMs: number;
  latestObservedWallMs: number | null;
  /** Age in ms since last valid face or pose measurement (for live sessions). */
  lastValidAgeMs: number | null;
  /** Total completed seconds observed in current ring for face/roll. */
  observedValidSeconds: number;
  /** Earliest second index still retained in the 600s ring. */
  earliestRetainedSecIndex: number;
  /** True when cursorMs < latestObservedMs (pinned historical view). */
  isViewingHistory: boolean;
  /** Lighting disclosure for current session. */
  lightingDisclosure: "normal" | "low_light_active" | "unknown";
  /** Range-filtered bins for charts (within [windowStartSec, cursorSecIndex)). */
  bins: OracleSecondBin[];
  /** Confirmed gesture episodes with onset in displayed range and confirmationMs <= cursorMs. */
  gesturesInRange: OracleGestureEpisode[];
  /** Eye closure episodes overlapping displayed range (clamped to cursorMs). */
  eyeEpisodesInRange: OracleEyeClosureEpisode[];
  /** Accepted read-only clinical event markers in displayed range. */
  clinicalEventsInRange: OracleClinicalEventMarker[];
  /** Actually observed simulation transitions (for ordinary 2D/3D simulation mode). */
  scenarioTransitions: OracleScenarioTransition[];
  /** Per-metric comparison results evaluated strictly up to cursorMs (zero look-ahead). */
  comparisons: {
    facial: OracleMetricComparison;
    roll: OracleMetricComparison;
    eyes: OracleMetricComparison;
  };
  /** Concise deterministic plain-language summary sentences with linked evidence. */
  summarySentences: OracleEvidenceLink[];
  /** Compact sparkline values (up to 30 honest points, null on missing intervals). */
  sparklineFacial: (number | null)[];
  /** Explicit reason when observation cannot produce comparisons (e.g. remote telemetry or gap). */
  statusDetail: string;
  /** Number of retained 1s bins currently held in memory for this binding. */
  retainedBinCount: number;
}
