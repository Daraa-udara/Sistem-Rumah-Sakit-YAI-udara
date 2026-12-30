import type { AcademySeatId } from "./config";

export type AcademyMode = "guided" | "challenge" | "replay";
export type AcademyDifficulty = "standard" | "busy";

export type AcademyLifecyclePhase =
  | "briefing"
  | "countdown"
  | "running"
  | "paused"
  | "completed"
  | "review"
  | "abandoned";

export type AcademyCueKind =
  | "phone_guard"
  | "sleeping_check"
  | "discomfort"
  | "code_blue"
  | "signal_gap"
  | "patient_request";

export type AcademyActionKind =
  | "inspect"
  | "record_review"
  | "log_check"
  | "acknowledge_request"
  | "record_signal_gap"
  | "assign_nurse";

export interface AcademyCaseSpec {
  caseId: string;
  seatId: AcademySeatId;
  zone: "A" | "B";
  kind: AcademyCueKind;
  onsetMs: number;
  title: string;
  sourceLabel: string;
  cueSummary: string;
  syntheticMetrics: {
    ear: number;
    headTiltDeg: number;
    painScore: number;
    postureNote: string;
  };
  /** Visible objective rule shown in briefing & detail panel (never hidden). */
  expectedAction: Exclude<AcademyActionKind, "inspect">;
  /** Whether an optional extra nurse assignment is allowed on this review-only case (incurs penalty). */
  allowOptionalExtraAssign?: boolean;
  basePoints: number;
  speedBonusPoints: number;
  speedBonusWindowMs?: number;
  /** On-scene duration in ms if a nurse is assigned. */
  taskDurationMs?: number;
  guidedHint: string;
}

export interface AcademyScenarioSpec {
  templateId: string;
  version: string;
  name: string;
  subtitle: string;
  learningGoal: string;
  difficulty: AcademyDifficulty;
  durationMs: number;
  nurseCount: number;
  seed: number;
  isFixedReference: boolean;
  cases: AcademyCaseSpec[];
  rubricSummary: string[];
}

export interface AcademyTraineeInput {
  inputId: string;
  seq: number;
  atMs: number;
  caseId: string;
  seatId: AcademySeatId;
  action: AcademyActionKind;
  nurseIndex?: number; // 1-based N1, N2
}

export type AcademyLogEntryKind =
  | "cue_appeared"
  | "trainee_action"
  | "action_rejected"
  | "nurse_arrived"
  | "nurse_returning"
  | "nurse_free"
  | "shift_ended";

export interface AcademyLogEntry {
  seq: number;
  atMs: number;
  kind: AcademyLogEntryKind;
  caseId?: string;
  seatId?: AcademySeatId;
  nurseIndex?: number;
  action?: AcademyActionKind;
  inputSeq?: number;
  label: string;
  detail: string;
  isExtraAssignment?: boolean;
  pointsDelta?: number;
}

export interface AcademyNurseInterval {
  nurseIndex: number;
  caseId: string;
  seatId: AcademySeatId;
  cueKind: AcademyCueKind;
  isExtraAssignment: boolean;
  assignedMs: number;
  arrivalMs: number;
  returnStartMs: number;
  freeMs: number;
  travelMs: number;
  taskDurationMs: number;
}

export interface AcademyCaseRuntimeState {
  spec: AcademyCaseSpec;
  visible: boolean;
  inspectedAtMs: number | null;
  fulfilledAtMs: number | null;
  fulfilledByAction: AcademyActionKind | null;
  assignedNurseIndex: number | null;
  assignedAtMs: number | null;
  arrivalAtMs: number | null;
  nurseFreeAtMs: number | null;
  extraAssignmentNurseIndex: number | null;
  extraAssignmentAtMs: number | null;
}

export interface AcademyNurseRuntimeState {
  nurseIndex: number;
  label: string;
  status: "free" | "outbound" | "at_seat" | "returning";
  caseId: string | null;
  seatId: AcademySeatId | null;
  assignedMs: number | null;
  arrivalMs: number | null;
  returnStartMs: number | null;
  freeMs: number | null;
  x: number;
  z: number;
  facingRad: number;
}

export interface AcademyEvaluatedState {
  atMs: number;
  cases: Record<string, AcademyCaseRuntimeState>;
  nurses: AcademyNurseRuntimeState[];
  nurseIntervals: AcademyNurseInterval[];
  log: AcademyLogEntry[];
  acceptedInputs: AcademyTraineeInput[];
  rejectedInputs: {
    input: AcademyTraineeInput;
    reason: string;
    code: "nurse_busy" | "case_inactive" | "already_fulfilled" | "invalid_action" | "out_of_window" | "duplicate";
  }[];
  extraAssignmentsCount: number;
}

export interface AcademyObjectiveLedgerItem {
  caseId: string;
  seatId: AcademySeatId;
  kind: AcademyCueKind;
  label: string;
  onsetMs: number;
  fulfilledAtMs: number | null;
  timeToActionMs: number | null;
  modeledArrivalMs: number | null;
  cueToArrivalMs: number | null;
  zeroFreeNurseWaitMs: number;
  freeNurseWaitMs: number;
  baseEarned: number;
  baseMax: number;
  bonusEarned: number;
  bonusMax: number;
  status: "on_time" | "late" | "missed" | "pending";
}

export interface AcademyCoachingPoint {
  id: string;
  title: string;
  whatHappened: string;
  evidenceSteps: { atMs: number; text: string; inputSeq?: number }[];
  practiceSuggestion: string;
  focusAtMs: number;
  retryFromMs: number;
  retryBeforeInputSeq?: number;
  replayWindowStartMs: number;
  replayWindowEndMs: number;
}

export interface AcademyScoreReport {
  isIncomplete: boolean;
  elapsedMs: number;
  rawEarnedPoints: number;
  penaltyPoints: number;
  totalScore: number; // clamped 0..100
  maxPossiblePoints: number;
  extraAssignmentsCount: number;
  codeBlueTotal: number;
  codeBlueAssigned: number;
  codeBlueMissed: number;
  codeBlueWithin10s: number;
  codeBlueLate: number;
  meanCodeBlueAssignMs: number | null;
  totalNurseBusyMs: number;
  availableNurseMs: number;
  utilizationPct: number;
  ledger: AcademyObjectiveLedgerItem[];
  coachingPoints: AcademyCoachingPoint[];
}

export interface AcademyCompletedAttempt {
  attemptId: string;
  label: string;
  originKind: "trainee" | "sample_attempt" | "example_retry" | "practice_retry";
  parentAttemptId: string | null;
  branchedFromMs: number | null;
  mode: AcademyMode;
  timeScale: number;
  pausedCount: number;
  interruptedCount: number;
  hintsUsed: number;
  completedAtIso: string;
  scenario: AcademyScenarioSpec;
  inputs: AcademyTraineeInput[];
  evaluated: AcademyEvaluatedState;
  score: AcademyScoreReport;
}

export interface AcademyAttemptComparison {
  compatible: boolean;
  incompatibilityReason?: string;
  scoreDelta: number;
  extraAssignmentsDelta: number;
  codeBlueWithin10sDelta: number;
  meanCodeBlueAssignDeltaMs: number | null;
  totalBusyDeltaMs: number;
  utilizationDeltaPct: number;
  perCase: {
    caseId: string;
    seatId: AcademySeatId;
    kind: AcademyCueKind;
    baseAssignMs: number | null;
    retryAssignMs: number | null;
    assignDeltaMs: number | null;
    basePoints: number;
    retryPoints: number;
    pointsDelta: number;
  }[];
}
