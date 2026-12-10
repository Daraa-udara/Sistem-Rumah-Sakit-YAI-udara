// Shared clinical domain types for AegisMed WaitingGuard AI.

export type SeatStatus =
  | "SAFE"
  | "SLEEPING_WARNING"
  | "PAIN_DISTRESS"
  | "CRITICAL_FAINT"
  | "DISPATCHED"
  | "EMPTY";

export type AlertLevel = "GREEN" | "YELLOW" | "ORANGE" | "RED" | "VIOLET";
export type WardZone = "A" | "B";
export type SourceMode = "sim" | "demo" | "webcam" | "scene3d";
export type TimeWarpMode = "REAL_5M" | "JUDGE_5S";
export type PaLanguage = "en-US" | "id-ID";
export type PostureContext = "NORMAL" | "LOOKING_DOWN_PHONE" | "SLUMPED" | "CLUTCHING";

export type ClinicalScenarioEvent =
  | "spawn_safe"
  | "trigger_sleeping"
  | "trigger_pain"
  | "trigger_faint"
  | "dispatch_nurse"
  | "mark_checked"
  | "clear_seat";

/** Normalized rectangle in 0..1 coordinates for 2D/CCTV bay positioning. */
export interface BayROI {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Real-time edge-AI biometric vector for a single waiting patient. */
export interface BiometricMetrics {
  /** Eye Aspect Ratio (closed threshold < 0.18). */
  ear: number;
  /** Cervical lateral head roll angle in degrees (faint threshold >= 28 deg). */
  headTiltDeg: number;
  /** Facial pain grimace score 0..100 (distress threshold >= 62%). */
  painScore: number;
  /** Continuous eyes-closed duration in seconds. */
  eyesClosedSec: number;
  /** PoseLandmarker upper-chest or head clutching gesture flag. */
  chestClutchDetected: boolean;
  /** Ambient bay luminance 0..100%. */
  luminancePct: number;
  /** Progress ratio 0..1 toward active alert threshold. */
  progressRatio: number;
}

export interface BiometricSample {
  t: number;
  ear: number;
  headTiltDeg: number;
  painScore: number;
}

export interface SeatState {
  id: string;
  label: string;
  zone: WardZone;
  zoneLabel: string;
  roi: BayROI;
  patientCode: string;
  chiefComplaint: string;
  status: SeatStatus;
  alertLevel: AlertLevel;
  postureContext: PostureContext;
  statusSince: number;
  alertStartedAt: number | null;
  metrics: BiometricMetrics;
  aiTriageNote: string;
  dispatchedNurse: string | null;
  checkedCount: number;
  sourceNode: "SIM_2D" | "DEMO_CCTV" | "LIVE_CAM" | "MOBILE_NODE";
  /** Manual scenario or nurse intervention lock timestamp. */
  overrideUntil: number | null;
}

export interface NurseMember {
  id: string;
  name: string;
  role: "triage_nurse" | "er_nurse" | "rapid_response" | "physician";
  zone: WardZone | "FRONTDESK" | "DOCTOR_ROOM";
  onShift: boolean;
  activeSeatId: string | null;
  responseCount: number;
}

export type TriageEventKind =
  | "PATIENT_ARRIVED"
  | "SLEEPING_ALERT"
  | "PAIN_ALERT"
  | "CODE_BLUE_FAINT"
  | "NURSE_DISPATCHED"
  | "WELLNESS_CHECKED"
  | "ESCORTED_TO_DOCTOR";

export interface TriageEvent {
  id: string;
  t: number;
  wall: number;
  seatId: string;
  seatLabel: string;
  kind: TriageEventKind;
  responseSec?: number;
  slaMet?: boolean;
  detail: string;
}

export interface NurseDispatchTask {
  id: string;
  seatId: string;
  seatLabel: string;
  zone: WardZone;
  kind: "CODE_BLUE" | "PAIN_EVAL" | "SLEEP_CHECK" | "DOCTOR_ESCORT";
  title: string;
  detail: string;
  priority: "critical" | "high" | "routine";
  createdAt: number;
  completed: boolean;
  responseSec?: number;
}

export interface DispatchAnimation {
  id: string;
  seatId: string;
  label: string;
  kind: "code_blue" | "pain" | "sleep_check" | "doctor_escort";
  startedAt: number;
}

export type DispatchRecordKind =
  | "code_blue_dispatch"
  | "pain_priority_escort"
  | "sleep_wellness_check"
  | "doctor_bay_transfer"
  | "triage_policy_update";

export interface DispatchRecord {
  id: string;
  wall: number;
  seatId: string;
  kind: DispatchRecordKind;
  label: string;
  responseSec: number;
  savedSec: number;
}

export interface AuditEntry {
  seq: number;
  wall: number;
  actor: "agent" | "frontdesk" | "nurse" | "system";
  action: string;
  detail: string;
  prevHash: string;
  hash: string;
}

export interface ClinicalKpis {
  patientsMonitored: number;
  codeBlueAlerts: number;
  painAlerts: number;
  sleepChecks: number;
  dispatchesCompleted: number;
  slaMet: number;
  slaTotal: number;
  totalResponseSec: number;
  falsePositivesSuppressed: number;
}

export type SurgePreset = "outpatient" | "er_surge" | "night_shift";

export interface SurgeAssumptions {
  preset: SurgePreset;
  nurses: number;
  doctors: number;
  manualNoticeSec: number;
  aiNoticeSec: number;
  codeBlueSlaSec: number;
}

export interface ClinicalSettings {
  timeWarpMode: TimeWarpMode;
  sleepRealSec: number;
  sleepJudgeSec: number;
  earClosedThreshold: number;
  headTiltFaintDeg: number;
  painThreshold: number;
  codeBlueSlaSec: number;
  demoSpeed: number;
  audioMuted: boolean;
  voicePaEnabled: boolean;
  paLanguage: PaLanguage;
  privacyWireframe: boolean;
  surge: SurgeAssumptions;
}

export interface SimStats {
  simMs: number;
  codeBluesCaught: number;
  painCaught: number;
  sleepChecked: number;
  escalationsMissed: number;
  slaMet: number;
  slaTotal: number;
  avgResponseSec: number;
  nursesBusy: number;
  nursesTotal: number;
  doctorBayOccupied: number;
  surgeProgress: number;
}

export interface SimScene {
  nurses: ({ kind: "code_blue" | "pain" | "sleep" | "escort"; seatId: string } | null)[];
  doctorBaySeats: string[];
  intakeCount: number;
}

export interface SimSample {
  t: number;
  aiAvgResp: number;
  manualAvgResp: number;
  aiUnattended: number;
  manualUnattended: number;
}

export interface VisionRuntimeStats {
  modelStatus: "idle" | "loading" | "ready" | "error";
  delegate: string;
  inferenceMs: number;
  loopFps: number;
  activeSeatId: string;
  luminancePct: number;
  error: string | null;
}

export interface SbarReport {
  priorityCode: string;
  situation: string;
  background: string;
  assessment: string;
  recommendation: string;
  generatedAt: string;
  poweredBy: string;
}
