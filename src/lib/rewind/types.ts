import type { PostureContext, SeatStatus } from "@/lib/types";

export type RewindAlertStatus =
  | "CRITICAL_FAINT"
  | "PAIN_DISTRESS"
  | "SLEEPING_WARNING";

export type RewindSource =
  | "SIM_MANUAL"
  | "SIM_SURGE"
  | "DEMO_CCTV"
  | "LIVE_CAM"
  | "MOBILE_NODE"
  | "REMOTE_SYNC"
  | "SYNTHETIC_EXAMPLE";

export type RewindClockDomain = "monotonic_ms" | "sim_ms" | "synthetic_ms";

export type RewindPoseFidelity =
  | "measured_signed"
  | "derived_unsigned"
  | "metrics_only"
  | "event_only";

export type RewindAvailability =
  | "full_pose"
  | "metrics_only"
  | "event_only"
  | "unavailable";

export type RewindCompletionState =
  | "collecting"
  | "complete"
  | "segmented_early";

export type RewindMarkerKind =
  | "ALERT_TRIGGER"
  | "ESCALATION"
  | "NURSE_DISPATCHED"
  | "WELLNESS_CHECKED"
  | "RESOLVED_SAFE"
  | "TRACKING_LOST"
  | "TRACKING_REACQUIRED"
  | "REFERENCE_POINT";

export interface RewindRuleSnapshot {
  earClosedThreshold: number;
  headTiltFaintDeg: number;
  painThreshold: number;
  activeSleepLimitSec: number;
}

/**
 * Strictly allowlisted derived telemetry sample.
 * Never holds raw video, frames, images, audio, face meshes, biometric templates,
 * names, patient codes, free-text notes, or full analyzer instances.
 */
export interface RewindSample {
  /** Timestamp in the segment's authoritative clock domain (ms). */
  tMs: number;
  /** False when tracking is lost or observation is unreliable. */
  valid: boolean;
  /** Accepted seat status at this instant. */
  status: SeatStatus;
  /** Derived posture context. */
  postureContext: PostureContext;
  /** Eye Aspect Ratio (omitted when unavailable). */
  ear?: number;
  /** Unsigned lateral head tilt in degrees (omitted when unavailable). */
  headTiltDeg?: number;
  /** Signed head roll in degrees (only populated when genuinely derived from landmarks). */
  signedHeadRollDeg?: number;
  /** Signed downward pitch in degrees (only populated when genuinely derived). */
  signedHeadPitchDeg?: number;
  /** Continuous eyes-closed duration in seconds (omitted when unavailable). */
  eyesClosedSec?: number;
  /** Facial pain grimace score 0..100 (omitted when unavailable). */
  painScore?: number;
  /** Derived chest/head clutching indicator. */
  chestClutchDetected?: boolean;
  /** Derived phone-lookdown indicator. */
  phoneUseDetected?: boolean;
  /** Pose fidelity of this sample. */
  poseFidelity: RewindPoseFidelity;
}

export interface RewindClipSample extends Omit<RewindSample, "tMs"> {
  /** Exact milliseconds relative to the alert trigger (0 = trigger instant). */
  relMs: number;
}

export interface RewindEventMarker {
  id: string;
  /** Milliseconds relative to the alert trigger (0 = trigger instant). */
  relMs: number;
  /** Wall-clock timestamp for display formatting only. */
  wallMs: number;
  kind: RewindMarkerKind;
  label: string;
  status?: SeatStatus;
  correlatedEventId?: string;
}

export interface RewindIncident {
  id: string;
  seatId: string;
  seatLabel: string;
  /** Non-identifying opaque occupancy/session key (never contains patient ID or name). */
  occupancySessionKey: string;
  source: RewindSource;
  sourceLabel: string;
  clockDomain: RewindClockDomain;
  alertStatus: RewindAlertStatus;
  /** Non-alert reference flag used only for synthetic baseline examples (e.g. B1 phone). */
  isReferenceFixture?: boolean;
  correlatedEventId?: string;
  episodeKey: string;
  /** Trigger instant in `clockDomain` (remains fixed even while post-roll fills). */
  triggerTimeMs: number;
  /** Wall-clock trigger timestamp for UI display. */
  triggerWallMs: number;
  /** Actual captured start relative to trigger (<= 0; never fabricated). */
  startRelMs: number;
  /** Actual captured end relative to trigger (>= 0). */
  endRelMs: number;
  completionState: RewindCompletionState;
  availability: RewindAvailability;
  poseFidelity: RewindPoseFidelity;
  isSyntheticExample: boolean;
  /** True when the alert originated from an instant manual simulation step change. */
  isStepTransition: boolean;
  ruleSnapshot?: RewindRuleSnapshot;
  samples: RewindClipSample[];
  markers: RewindEventMarker[];
  hasGaps: boolean;
  linkedIncidentId?: string;
}

export interface RewindPoseState {
  reliable: boolean;
  /** True when angles are illustrative rather than signed landmark measurements. */
  isIllustrative: boolean;
  torsoRollRad: number;
  torsoPitchRad: number;
  headRollRad: number;
  headPitchRad: number;
  headYawRad: number;
  eyesClosed: boolean;
  holdingPhone: boolean;
  clutchingChest: boolean;
  status: SeatStatus;
  postureContext: PostureContext;
}

export interface RewindEvaluatedFrame {
  relMs: number;
  reliable: boolean;
  inBounds: boolean;
  status: SeatStatus;
  postureContext: PostureContext;
  ear?: number;
  headTiltDeg?: number;
  signedHeadRollDeg?: number;
  signedHeadPitchDeg?: number;
  eyesClosedSec?: number;
  painScore?: number;
  chestClutchDetected?: boolean;
  phoneUseDetected?: boolean;
  poseFidelity: RewindPoseFidelity;
  pose: RewindPoseState;
  activeMarker?: RewindEventMarker;
}

export interface WhatChangedItem {
  id: string;
  label: string;
  detail: string;
  tone: "neutral" | "safe" | "warning" | "critical";
}

export interface RewindObservationInput {
  seatId: string;
  seatLabel?: string;
  source: RewindSource;
  clockDomain: RewindClockDomain;
  timeMs: number;
  wallMs?: number;
  valid: boolean;
  status: SeatStatus;
  postureContext: PostureContext;
  ear?: number;
  headTiltDeg?: number;
  signedHeadRollDeg?: number;
  signedHeadPitchDeg?: number;
  eyesClosedSec?: number;
  painScore?: number;
  chestClutchDetected?: boolean;
  phoneUseDetected?: boolean;
  poseFidelity: RewindPoseFidelity;
  correlatedEventId?: string;
  isStepTransition?: boolean;
  ruleSnapshot?: RewindRuleSnapshot;
}

export type RewindSpeed = 0.25 | 0.5 | 1;
export type RewindCameraPreset = "three_quarter" | "front" | "side";
export type RewindExampleId = "a4_example" | "b1_example";
