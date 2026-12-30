export type GuardianSourceKind =
  | "none"
  | "webcam"
  | "screen_share"
  | "uploaded_file"
  | "demo_clip"
  | "synthetic_fallback"
  | "simulation"
  | "remote_telemetry";

export type GuardianLifecycle =
  | "unassigned"
  | "stopped"
  | "paused"
  | "starting"
  | "active"
  | "permission_denied"
  | "track_ended"
  | "error"
  | "suspended_hidden";

export type GuardianHeadlineCode =
  | "unassigned"
  | "stopped"
  | "paused"
  | "suspended"
  | "permission_denied"
  | "track_ended"
  | "source_error"
  | "checking"
  | "startup_delay"
  | "frames_stalled"
  | "analysis_delayed"
  | "model_error"
  | "tracking_lost"
  | "tracking_limited"
  | "recovering"
  | "tracking"
  | "telemetry_only"
  | "synthetic_sim";

export type GuardianSeverity = "neutral" | "ok" | "info" | "warning" | "critical";

export type GuardianSignalDetailStatus =
  | "available"
  | "missing"
  | "pending"
  | "delayed"
  | "failed"
  | "unsupported";

export type GuardianLightingStatus = "unknown" | "normal" | "low_light";

export type GuardianFrameDeliveryStatus =
  | "inactive"
  | "checking"
  | "updating"
  | "stalled"
  | "muted"
  | "ended"
  | "playback_updating"
  | "telemetry_only";

export type GuardianStripCellState =
  | "unobserved"
  | "inactive"
  | "checking"
  | "tracking"
  | "limited"
  | "lost"
  | "stalled"
  | "low_light";

export interface GuardianStripCell {
  bucketIndex: number;
  eligible: boolean;
  usable: boolean;
  state: GuardianStripCellState;
}

export interface GuardianAvailabilitySummary {
  state: "inactive" | "collecting" | "ready";
  usable: number;
  eligible: number;
  pct: number | null;
  lightingUnknown: boolean;
}

export interface GuardianRecheckState {
  status: "idle" | "checking" | "verified" | "issue_persists" | "timeout";
  startedAtMs: number | null;
  completedAtMs: number | null;
  message: string | null;
}

export interface GuardianTransitionEntry {
  id: string;
  seatId: string;
  wallMs: number;
  monotonicMs: number;
  fromCode: GuardianHeadlineCode;
  toCode: GuardianHeadlineCode;
  summary: string;
  sourceKind: GuardianSourceKind;
  isRecovery: boolean;
  isSessionEnd: boolean;
}

export interface GuardianSeatSignalSnapshot {
  seatId: string;
  generationId: number;
  sourceKind: GuardianSourceKind;
  sourceLabel: string;
  /** Explicit provenance limitation notice (e.g. shared screen, playback, telemetry-only). */
  sourceNotice: string | null;
  /** True ONLY for direct live camera feeds (excludes demo clips, uploads, screen share, remote telemetry, sim). */
  isVerifiedLiveSource: boolean;
  /** True when a real media pipeline (webcam, screen share, upload, demo clip) is assigned to this seat. */
  isAssignedFeed: boolean;
  lifecycle: GuardianLifecycle;
  headlineCode: GuardianHeadlineCode;
  headlineLabel: string;
  severity: GuardianSeverity;
  frameStatus: GuardianFrameDeliveryStatus;
  frameStatusLabel: string;
  faceStatus: GuardianSignalDetailStatus;
  faceMissingMs: number;
  shoulderStatus: GuardianSignalDetailStatus;
  shouldersMissingMs: number;
  lightingStatus: GuardianLightingStatus;
  lowLightActive: boolean;
  lowLightDurationMs: number;
  lastLuminancePct: number | null;
  issueDurationMs: number;
  lastReliableAtMs: number | null;
  lastReliableWallMs: number | null;
  lastRemoteReceiptWallMs: number | null;
  /** All active contributing reasons (e.g., tracking limited + low light simultaneously). */
  reasons: string[];
  /** Concise operator-facing explanation matching Section 1 style. */
  explanation: string;
  /** Specific next check tailored to the root cause. */
  nextCheck: string;
  availability: GuardianAvailabilitySummary;
  strip: GuardianStripCell[];
  recheck: GuardianRecheckState;
  updatedAtMs: number;
}

export interface GuardianSignalSummary {
  assignedCount: number;
  unassignedCount: number;
  verifiedLiveAssigned: number;
  verifiedLiveTracking: number;
  issueCount: number;
  limitedCount: number;
  lostOrStalledCount: number;
  lowLightCount: number;
  telemetryOnlyCount: number;
  playbackCount: number;
  headlineBadgeText: string;
  headlineBadgeTone: GuardianSeverity;
}
