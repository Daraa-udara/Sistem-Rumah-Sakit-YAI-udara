import { GUARDIAN_CONFIG, type GuardianConfig } from "./config";
import type {
  GuardianAvailabilitySummary,
  GuardianFrameDeliveryStatus,
  GuardianHeadlineCode,
  GuardianLifecycle,
  GuardianLightingStatus,
  GuardianRecheckState,
  GuardianSeatSignalSnapshot,
  GuardianSeverity,
  GuardianSignalDetailStatus,
  GuardianSignalSummary,
  GuardianSourceKind,
  GuardianStripCell,
  GuardianStripCellState,
  GuardianTransitionEntry,
} from "./signalTypes";

export const GUARDIAN_SEAT_IDS = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;

export interface MinimalLandmarkPoint {
  x: number;
  y: number;
  visibility?: number;
}

/**
 * Validates MediaPipe FaceLandmarker landmarks (finite in-frame coordinates).
 */
export function hasValidFaceLandmarks(
  landmarks: readonly MinimalLandmarkPoint[] | null | undefined,
): boolean {
  if (!landmarks || landmarks.length < 264) return false;
  const checkIdx = [1, 33, 263];
  for (const idx of checkIdx) {
    const pt = landmarks[idx];
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
    if (pt.x < -0.05 || pt.x > 1.05 || pt.y < -0.05 || pt.y > 1.05) return false;
  }
  return true;
}

/**
 * Validates MediaPipe PoseLandmarker shoulder landmarks (indices 11 and 12)
 * using finite in-frame coordinates and the project's existing visibility check (> 0.35).
 */
export function hasValidShoulderLandmarks(
  landmarks: readonly MinimalLandmarkPoint[] | null | undefined,
): boolean {
  if (!landmarks || landmarks.length <= 12) return false;
  const lShoulder = landmarks[11];
  const rShoulder = landmarks[12];
  if (!lShoulder || !rShoulder) return false;
  for (const pt of [lShoulder, rShoulder]) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return false;
    if (pt.x < -0.05 || pt.x > 1.05 || pt.y < -0.05 || pt.y > 1.05) return false;
    if (pt.visibility !== undefined && pt.visibility <= 0.35) return false;
  }
  return true;
}

export function sourceDisplayInfo(kind: GuardianSourceKind): {
  label: string;
  notice: string | null;
  isVerifiedLive: boolean;
  isAssignedFeed: boolean;
} {
  switch (kind) {
    case "webcam":
      return {
        label: "Webcam",
        notice: "Direct webcam binding (operator-assigned seat; identity and framing uncalibrated).",
        isVerifiedLive: true,
        isAssignedFeed: true,
      };
    case "screen_share":
      return {
        label: "Shared screen",
        notice:
          "Shared screen · upstream camera freshness unknown. Advancing screen frames cannot prove the original CCTV feed is live or moving.",
        isVerifiedLive: false,
        isAssignedFeed: true,
      };
    case "uploaded_file":
      return {
        label: "Local video playback",
        notice: "Uploaded local video playback — excluded from verified live camera totals.",
        isVerifiedLive: false,
        isAssignedFeed: true,
      };
    case "demo_clip":
      return {
        label: "Demo CCTV playback",
        notice: "Sample CCTV clip playback — excluded from verified live camera totals.",
        isVerifiedLive: false,
        isAssignedFeed: true,
      };
    case "synthetic_fallback":
      return {
        label: "Synthetic wireframe",
        notice: "Synthetic wireframe fallback active — no live video feed.",
        isVerifiedLive: false,
        isAssignedFeed: false,
      };
    case "remote_telemetry":
      return {
        label: "Telemetry only",
        notice:
          "Remote seat snapshot only — insufficient evidence to verify frame delivery or fresh face/pose tracking.",
        isVerifiedLive: false,
        isAssignedFeed: false,
      };
    case "simulation":
      return {
        label: "Simulation",
        notice: "Simulated ward mode — no live optical feed assigned.",
        isVerifiedLive: false,
        isAssignedFeed: false,
      };
    default:
      return {
        label: "Unassigned",
        notice: null,
        isVerifiedLive: false,
        isAssignedFeed: false,
      };
  }
}

interface ActiveBucketAccumulator {
  bucketIndex: number;
  eligible: boolean;
  sawFrame: boolean;
  sawFaceFound: boolean;
  sawShouldersFound: boolean;
  sawLowLightActive: boolean;
  sawStallOrError: boolean;
  sawFaceMissing: boolean;
  sawShouldersMissing: boolean;
}

interface InternalSeatBinding {
  seatId: string;
  generationId: number;
  sourceKind: GuardianSourceKind;
  lifecycle: GuardianLifecycle;
  lifecycleChangedAtMs: number;
  sessionStartMs: number;
  privacyWireframeOverlay: boolean;
  trackMuted: boolean;
  errorMessage: string | null;

  // Frame delivery
  lastFrameAtMs: number | null;
  lastMediaTimeSec: number | null;
  hadAdvancingFrame: boolean;

  // Face detector (fresh runs only)
  lastFaceRunAtMs: number | null;
  lastFaceFoundAtMs: number | null;
  faceMissingSinceMs: number | null;
  faceFailedMessage: string | null;

  // Pose / Shoulders detector (fresh runs only — NEVER reused ticks!)
  lastPoseRunAtMs: number | null;
  lastShouldersFoundAtMs: number | null;
  shouldersMissingSinceMs: number | null;
  poseFailedMessage: string | null;

  // Combined missing tracking & recovery hysteresis
  bothMissingSinceMs: number | null;
  eitherMissingSinceMs: number | null;
  hadTrackingOrSourceIssue: boolean;
  recoveryStreakStartMs: number | null;
  lastReliableAtMs: number | null;
  lastReliableWallMs: number | null;

  // Fresh luminance evidence
  lastFreshLumAtMs: number | null;
  lastLumPct: number | null;
  lowLightStreakStartMs: number | null;
  normalLightStreakStartMs: number | null;
  lowLightActive: boolean;
  lowLightActivatedAtMs: number | null;

  // Remote telemetry-only
  lastRemoteReceiptWallMs: number | null;

  // Headline & issue tracking (deduplicated per binding & reason)
  headlineCode: GuardianHeadlineCode;
  issueStartedAtMs: number | null;

  // Rolling 500ms interval buckets
  currentBucket: ActiveBucketAccumulator | null;
  completedBuckets: GuardianStripCell[];

  // Recheck workflow
  recheck: GuardianRecheckState;
}

function createEmptySeat(seatId: string, nowMs: number): InternalSeatBinding {
  return {
    seatId,
    generationId: 0,
    sourceKind: "none",
    lifecycle: "unassigned",
    lifecycleChangedAtMs: nowMs,
    sessionStartMs: nowMs,
    privacyWireframeOverlay: false,
    trackMuted: false,
    errorMessage: null,
    lastFrameAtMs: null,
    lastMediaTimeSec: null,
    hadAdvancingFrame: false,
    lastFaceRunAtMs: null,
    lastFaceFoundAtMs: null,
    faceMissingSinceMs: null,
    faceFailedMessage: null,
    lastPoseRunAtMs: null,
    lastShouldersFoundAtMs: null,
    shouldersMissingSinceMs: null,
    poseFailedMessage: null,
    bothMissingSinceMs: null,
    eitherMissingSinceMs: null,
    hadTrackingOrSourceIssue: false,
    recoveryStreakStartMs: null,
    lastReliableAtMs: null,
    lastReliableWallMs: null,
    lastFreshLumAtMs: null,
    lastLumPct: null,
    lowLightStreakStartMs: null,
    normalLightStreakStartMs: null,
    lowLightActive: false,
    lowLightActivatedAtMs: null,
    lastRemoteReceiptWallMs: null,
    headlineCode: "unassigned",
    issueStartedAtMs: null,
    currentBucket: null,
    completedBuckets: [],
    recheck: { status: "idle", startedAtMs: null, completedAtMs: null, message: null },
  };
}

function formatSec(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

export class GuardianSignalEngine {
  private readonly cfg: GuardianConfig;
  private readonly seats = new Map<string, InternalSeatBinding>();
  private transitions: GuardianTransitionEntry[] = [];
  private generationSeq = 1;
  private transitionSeq = 1;
  private hidden = false;
  private activeBoundSeatId: string | null = null;
  private lastEvaluatedMs = 0;

  constructor(config: Partial<GuardianConfig> = {}, initialNowMs = 0) {
    this.cfg = { ...GUARDIAN_CONFIG, ...config };
    this.lastEvaluatedMs = initialNowMs;
    for (const id of GUARDIAN_SEAT_IDS) {
      this.seats.set(id, createEmptySeat(id, initialNowMs));
    }
  }

  private getSeat(seatId: string, nowMs: number): InternalSeatBinding {
    let s = this.seats.get(seatId);
    if (!s) {
      s = createEmptySeat(seatId, nowMs);
      this.seats.set(seatId, s);
    }
    return s;
  }

  /**
   * Binds (or replaces) the single active optical feed onto `seatId`.
   * Leaves any previously bound seat strictly `unassigned` with zero inherited state,
   * and returns the new monotonic `generationId` used to reject late callbacks.
   */
  bindSource(params: {
    seatId: string;
    sourceKind: GuardianSourceKind;
    lifecycle: GuardianLifecycle;
    nowMs: number;
    wallMs?: number;
    errorMessage?: string | null;
    privacyWireframeOverlay?: boolean;
  }): number {
    const {
      seatId,
      sourceKind,
      lifecycle,
      nowMs,
      wallMs = Date.now(),
      errorMessage = null,
      privacyWireframeOverlay = false,
    } = params;

    // Unassign previously bound seat cleanly when reassigning to a different seat
    if (this.activeBoundSeatId && this.activeBoundSeatId !== seatId) {
      this.unassignSeat(this.activeBoundSeatId, nowMs, wallMs, "Reassigned to another seat");
    }

    const gen = ++this.generationSeq;
    const prev = this.getSeat(seatId, nowMs);
    const prevCode = prev.headlineCode;

    // Fresh clean seat binding — NEVER inherits history, timers, or availability from prior binding!
    const fresh = createEmptySeat(seatId, nowMs);
    fresh.generationId = gen;
    fresh.sourceKind = sourceKind;
    fresh.lifecycle = this.hidden && (lifecycle === "active" || lifecycle === "starting")
      ? "suspended_hidden"
      : lifecycle;
    fresh.lifecycleChangedAtMs = nowMs;
    fresh.sessionStartMs = nowMs;
    fresh.errorMessage = errorMessage;
    fresh.privacyWireframeOverlay = privacyWireframeOverlay;
    fresh.lastRemoteReceiptWallMs = prev.lastRemoteReceiptWallMs;

    this.seats.set(seatId, fresh);
    this.activeBoundSeatId = sourceKind === "none" ? null : seatId;

    const snap = this.evaluateSeat(fresh, nowMs, wallMs);
    if (prevCode !== snap.headlineCode && (prevCode !== "unassigned" || snap.headlineCode !== "unassigned")) {
      this.pushTransition({
        seatId,
        wallMs,
        monotonicMs: nowMs,
        fromCode: prevCode,
        toCode: snap.headlineCode,
        summary: `${sourceDisplayInfo(sourceKind).label} · ${snap.headlineLabel}`,
        sourceKind,
        isRecovery: false,
        isSessionEnd: lifecycle === "stopped" || lifecycle === "unassigned",
      });
    }
    return gen;
  }

  unassignSeat(seatId: string, nowMs: number, wallMs = Date.now(), reason = "Session ended"): void {
    const prev = this.getSeat(seatId, nowMs);
    const prevCode = prev.headlineCode;
    const prevSource = prev.sourceKind;
    const fresh = createEmptySeat(seatId, nowMs);
    fresh.generationId = ++this.generationSeq;
    fresh.lastRemoteReceiptWallMs = prev.lastRemoteReceiptWallMs;
    this.seats.set(seatId, fresh);
    if (this.activeBoundSeatId === seatId) {
      this.activeBoundSeatId = null;
    }
    if (prevCode !== "unassigned" && prevCode !== "stopped" && prevCode !== "telemetry_only") {
      this.pushTransition({
        seatId,
        wallMs,
        monotonicMs: nowMs,
        fromCode: prevCode,
        toCode: "unassigned",
        summary: reason,
        sourceKind: prevSource,
        isRecovery: false,
        isSessionEnd: true,
      });
    }
  }

  /** Updates lifecycle on the current generation without discarding history (e.g. pause, track mute/ended, permission denied). */
  updateLifecycle(params: {
    seatId: string;
    generationId: number;
    lifecycle: GuardianLifecycle;
    nowMs: number;
    wallMs?: number;
    trackMuted?: boolean;
    errorMessage?: string | null;
  }): boolean {
    const s = this.getSeat(params.seatId, params.nowMs);
    if (s.generationId !== params.generationId) return false;
    const wallMs = params.wallMs ?? Date.now();
    this.advanceBuckets(s, params.nowMs);

    const prevCode = s.headlineCode;
    s.lifecycle = params.lifecycle;
    s.lifecycleChangedAtMs = params.nowMs;
    if (typeof params.trackMuted === "boolean") s.trackMuted = params.trackMuted;
    if (params.errorMessage !== undefined) s.errorMessage = params.errorMessage;
    if (params.lifecycle === "paused" || params.lifecycle === "stopped") {
      s.recoveryStreakStartMs = null;
    }

    const snap = this.evaluateSeat(s, params.nowMs, wallMs);
    this.maybeLogTransition(s, prevCode, snap, params.nowMs, wallMs);
    return true;
  }

  /** Suspend/resume Guardian evaluation on document visibility change without counting hidden time as downtime. */
  setDocumentHidden(hidden: boolean, nowMs: number, wallMs = Date.now()): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    for (const s of this.seats.values()) {
      if (s.sourceKind === "none" || s.sourceKind === "simulation" || s.sourceKind === "remote_telemetry") {
        continue;
      }
      this.advanceBuckets(s, nowMs);
      if (hidden) {
        if (s.lifecycle === "active" || s.lifecycle === "starting") {
          s.lifecycle = "suspended_hidden";
          s.lifecycleChangedAtMs = nowMs;
          s.recoveryStreakStartMs = null;
        }
      } else if (s.lifecycle === "suspended_hidden") {
        // Return to "starting" (Checking) until fresh evidence arrives
        s.lifecycle = "starting";
        s.lifecycleChangedAtMs = nowMs;
        s.hadAdvancingFrame = false;
        s.lastFrameAtMs = null;
        s.lastFaceRunAtMs = null;
        s.lastPoseRunAtMs = null;
        s.recoveryStreakStartMs = null;
      }
      this.evaluateSeat(s, nowMs, wallMs);
    }
  }

  /** Records a genuine advancing video frame (via requestVideoFrameCallback or advancing mediaTime fallback). */
  onVideoFrame(params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    mediaTimeSec?: number;
    viaRvfc?: boolean;
    isSeekOrLoop?: boolean;
  }): boolean {
    const s = this.getSeat(params.seatId, params.nowMs);
    if (s.generationId !== params.generationId) return false;
    if (s.lifecycle === "stopped" || s.lifecycle === "paused" || s.lifecycle === "suspended_hidden") {
      return false;
    }

    const wallMs = params.wallMs ?? Date.now();
    const isMediaJump =
      params.isSeekOrLoop ||
      (typeof params.mediaTimeSec === "number" &&
        s.lastMediaTimeSec !== null &&
        (params.mediaTimeSec < s.lastMediaTimeSec - 0.1 ||
          params.mediaTimeSec - s.lastMediaTimeSec > 4.0));

    if (isMediaJump) {
      // Clear rolling intervals cleanly on seek/loop without faking continuity
      s.completedBuckets = [];
      s.currentBucket = null;
      s.sessionStartMs = params.nowMs;
      s.lastMediaTimeSec = params.mediaTimeSec ?? null;
      s.lastFrameAtMs = params.nowMs;
      s.hadAdvancingFrame = true;
      s.lifecycle = "active";
      s.recoveryStreakStartMs = null;
      this.evaluateSeat(s, params.nowMs, wallMs);
      return true;
    }

    // Fallback check when rVFC is unavailable: repeated renders of the SAME mediaTime do NOT refresh observations!
    if (!params.viaRvfc && typeof params.mediaTimeSec === "number") {
      if (s.lastMediaTimeSec !== null && params.mediaTimeSec <= s.lastMediaTimeSec + 0.0005) {
        return false;
      }
      s.lastMediaTimeSec = params.mediaTimeSec;
    } else if (typeof params.mediaTimeSec === "number") {
      s.lastMediaTimeSec = params.mediaTimeSec;
    }

    this.advanceBuckets(s, params.nowMs);
    const prevCode = s.headlineCode;
    s.lastFrameAtMs = params.nowMs;
    s.hadAdvancingFrame = true;
    s.trackMuted = false;
    if (s.lifecycle === "starting") {
      s.lifecycle = "active";
      s.lifecycleChangedAtMs = params.nowMs;
    }
    if (s.currentBucket) {
      s.currentBucket.sawFrame = true;
    }

    const snap = this.evaluateSeat(s, params.nowMs, wallMs);
    this.maybeLogTransition(s, prevCode, snap, params.nowMs, wallMs);
    return true;
  }

  /** Records a genuine fresh FaceLandmarker detector execution (never stale/reused). */
  onFaceResult(params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    ran: boolean;
    found: boolean;
    failed?: boolean;
    errorMessage?: string | null;
  }): boolean {
    const s = this.getSeat(params.seatId, params.nowMs);
    if (s.generationId !== params.generationId) return false;
    if (!params.ran || s.lifecycle === "stopped" || s.lifecycle === "paused" || s.lifecycle === "suspended_hidden") {
      return false;
    }
    const wallMs = params.wallMs ?? Date.now();
    this.advanceBuckets(s, params.nowMs);
    const prevCode = s.headlineCode;

    if (params.failed) {
      s.faceFailedMessage = params.errorMessage ?? "Face detector error";
      s.recoveryStreakStartMs = null;
      const snap = this.evaluateSeat(s, params.nowMs, wallMs);
      this.maybeLogTransition(s, prevCode, snap, params.nowMs, wallMs);
      return true;
    }

    s.faceFailedMessage = null;
    s.lastFaceRunAtMs = params.nowMs;
    if (params.found) {
      s.lastFaceFoundAtMs = params.nowMs;
      s.faceMissingSinceMs = null;
      if (s.currentBucket) s.currentBucket.sawFaceFound = true;
    } else {
      if (s.faceMissingSinceMs === null) s.faceMissingSinceMs = params.nowMs;
      s.recoveryStreakStartMs = null;
      if (s.currentBucket) s.currentBucket.sawFaceMissing = true;
    }

    this.updateCombinedSignalStreaks(s, params.nowMs, wallMs);
    const snap = this.evaluateSeat(s, params.nowMs, wallMs);
    this.maybeLogTransition(s, prevCode, snap, params.nowMs, wallMs);
    return true;
  }

  /** Records a genuine fresh PoseLandmarker shoulder check (landmarks 11 & 12) — NEVER cached alternating ticks! */
  onPoseResult(params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    ran: boolean;
    shouldersFound: boolean;
    failed?: boolean;
    errorMessage?: string | null;
  }): boolean {
    const s = this.getSeat(params.seatId, params.nowMs);
    if (s.generationId !== params.generationId) return false;
    if (!params.ran || s.lifecycle === "stopped" || s.lifecycle === "paused" || s.lifecycle === "suspended_hidden") {
      return false;
    }
    const wallMs = params.wallMs ?? Date.now();
    this.advanceBuckets(s, params.nowMs);
    const prevCode = s.headlineCode;

    if (params.failed) {
      s.poseFailedMessage = params.errorMessage ?? "Pose detector error";
      s.recoveryStreakStartMs = null;
      const snap = this.evaluateSeat(s, params.nowMs, wallMs);
      this.maybeLogTransition(s, prevCode, snap, params.nowMs, wallMs);
      return true;
    }

    s.poseFailedMessage = null;
    s.lastPoseRunAtMs = params.nowMs;
    if (params.shouldersFound) {
      s.lastShouldersFoundAtMs = params.nowMs;
      s.shouldersMissingSinceMs = null;
      if (s.currentBucket) s.currentBucket.sawShouldersFound = true;
    } else {
      if (s.shouldersMissingSinceMs === null) s.shouldersMissingSinceMs = params.nowMs;
      s.recoveryStreakStartMs = null;
      if (s.currentBucket) s.currentBucket.sawShouldersMissing = true;
    }

    this.updateCombinedSignalStreaks(s, params.nowMs, wallMs);
    const snap = this.evaluateSeat(s, params.nowMs, wallMs);
    this.maybeLogTransition(s, prevCode, snap, params.nowMs, wallMs);
    return true;
  }

  /** Records a genuine fresh luminance sample (never startup defaults or cached reads). */
  onLuminanceSample(params: {
    seatId: string;
    generationId: number;
    nowMs: number;
    wallMs?: number;
    luminancePct: number;
    isFreshSample: boolean;
  }): boolean {
    const s = this.getSeat(params.seatId, params.nowMs);
    if (s.generationId !== params.generationId || !params.isFreshSample) return false;
    if (s.lifecycle === "stopped" || s.lifecycle === "paused" || s.lifecycle === "suspended_hidden") {
      return false;
    }
    const wallMs = params.wallMs ?? Date.now();
    this.advanceBuckets(s, params.nowMs);

    // If previous luminance sample expired beyond freshness limit, break running streaks first
    if (s.lastFreshLumAtMs !== null && params.nowMs - s.lastFreshLumAtMs > this.cfg.luminanceFreshnessMs) {
      s.lowLightStreakStartMs = null;
      s.normalLightStreakStartMs = null;
    }

    s.lastFreshLumAtMs = params.nowMs;
    s.lastLumPct = params.luminancePct;
    const isLow = params.luminancePct < this.cfg.lowLightPctThreshold;

    if (isLow) {
      s.normalLightStreakStartMs = null;
      if (s.lowLightStreakStartMs === null) s.lowLightStreakStartMs = params.nowMs;
      if (!s.lowLightActive && params.nowMs - s.lowLightStreakStartMs >= this.cfg.lowLightSustainMs) {
        s.lowLightActive = true;
        s.lowLightActivatedAtMs = s.lowLightStreakStartMs;
      }
    } else {
      s.lowLightStreakStartMs = null;
      if (s.normalLightStreakStartMs === null) s.normalLightStreakStartMs = params.nowMs;
      if (s.lowLightActive && params.nowMs - s.normalLightStreakStartMs >= this.cfg.lowLightClearMs) {
        s.lowLightActive = false;
        s.lowLightActivatedAtMs = null;
      }
    }

    if (s.currentBucket && s.lowLightActive) {
      s.currentBucket.sawLowLightActive = true;
    }

    this.updateCombinedSignalStreaks(s, params.nowMs, wallMs);
    this.evaluateSeat(s, params.nowMs, wallMs);
    return true;
  }

  /** Records receipt of a remote telemetry-only seat snapshot (explicitly NOT verified video). */
  onRemoteTelemetryReceipt(seatId: string, nowMs: number, wallMs = Date.now()): void {
    const s = this.getSeat(seatId, nowMs);
    s.lastRemoteReceiptWallMs = wallMs;
    if (s.sourceKind === "none" || s.sourceKind === "simulation") {
      s.sourceKind = "remote_telemetry";
      s.lifecycle = "active";
      this.evaluateSeat(s, nowMs, wallMs);
    }
  }

  /** Initiates an honest Recheck that waits for new evidence after `nowMs` (never forces green or mutates history). */
  startRecheck(seatId: string, nowMs: number): void {
    const s = this.getSeat(seatId, nowMs);
    s.recheck = {
      status: "checking",
      startedAtMs: nowMs,
      completedAtMs: null,
      message: "Waiting for fresh detector evidence…",
    };
  }

  /** Independent low-frequency watchdog tick (accounts for every elapsed 500ms interval even with absent callbacks). */
  tickWatchdog(nowMs: number, wallMs = Date.now()): void {
    this.lastEvaluatedMs = nowMs;
    for (const s of this.seats.values()) {
      if (s.sourceKind === "none" || s.sourceKind === "simulation" || s.sourceKind === "remote_telemetry") {
        continue;
      }
      this.advanceBuckets(s, nowMs);
      const prevCode = s.headlineCode;
      this.breakExpiredFreshnessStreaks(s, nowMs);
      const snap = this.evaluateSeat(s, nowMs, wallMs);
      this.maybeLogTransition(s, prevCode, snap, nowMs, wallMs);
    }
  }

  private breakExpiredFreshnessStreaks(s: InternalSeatBinding, nowMs: number): void {
    const faceFresh =
      s.lastFaceFoundAtMs !== null && nowMs - s.lastFaceFoundAtMs <= this.cfg.detectorFreshnessMs;
    const poseFresh =
      s.lastShouldersFoundAtMs !== null &&
      nowMs - s.lastShouldersFoundAtMs <= this.cfg.detectorFreshnessMs;

    if (!faceFresh || !poseFresh || s.lowLightActive) {
      s.recoveryStreakStartMs = null;
    }
    if (s.lastFreshLumAtMs !== null && nowMs - s.lastFreshLumAtMs > this.cfg.luminanceFreshnessMs) {
      s.lowLightStreakStartMs = null;
      s.normalLightStreakStartMs = null;
    }
  }

  private updateCombinedSignalStreaks(s: InternalSeatBinding, nowMs: number, wallMs: number): void {
    const frameFresh =
      s.lastFrameAtMs !== null && nowMs - s.lastFrameAtMs <= this.cfg.frameStallMs;
    const faceFoundFresh =
      s.lastFaceFoundAtMs !== null && nowMs - s.lastFaceFoundAtMs <= this.cfg.detectorFreshnessMs;
    const shouldersFoundFresh =
      s.lastShouldersFoundAtMs !== null &&
      nowMs - s.lastShouldersFoundAtMs <= this.cfg.detectorFreshnessMs;
    const faceConfirmedMissing = s.faceMissingSinceMs !== null;
    const shouldersConfirmedMissing = s.shouldersMissingSinceMs !== null;

    if (faceConfirmedMissing && shouldersConfirmedMissing) {
      const bothStart = Math.max(s.faceMissingSinceMs!, s.shouldersMissingSinceMs!);
      if (s.bothMissingSinceMs === null) s.bothMissingSinceMs = bothStart;
    } else {
      s.bothMissingSinceMs = null;
    }

    if (faceConfirmedMissing || shouldersConfirmedMissing) {
      const eitherStart =
        faceConfirmedMissing && shouldersConfirmedMissing
          ? Math.min(s.faceMissingSinceMs!, s.shouldersMissingSinceMs!)
          : (s.faceMissingSinceMs ?? s.shouldersMissingSinceMs)!;
      if (s.eitherMissingSinceMs === null) s.eitherMissingSinceMs = eitherStart;
    } else {
      s.eitherMissingSinceMs = null;
    }

    // Qualifying reliable view: fresh advancing video + fresh face & shoulders within 500ms + no active low-light warning
    const pairWithinWindow =
      faceFoundFresh &&
      shouldersFoundFresh &&
      Math.abs(s.lastFaceFoundAtMs! - s.lastShouldersFoundAtMs!) <= this.cfg.detectorFreshnessMs;

    if (frameFresh && pairWithinWindow && !s.lowLightActive) {
      const earlierSampleMs = Math.min(s.lastFaceFoundAtMs!, s.lastShouldersFoundAtMs!);
      if (s.lastReliableAtMs === null || earlierSampleMs > s.lastReliableAtMs) {
        s.lastReliableAtMs = earlierSampleMs;
        s.lastReliableWallMs = wallMs - Math.max(0, nowMs - earlierSampleMs);
      }
      if (s.hadTrackingOrSourceIssue) {
        if (s.recoveryStreakStartMs === null) s.recoveryStreakStartMs = nowMs;
      }
    } else {
      s.recoveryStreakStartMs = null;
    }
  }

  private advanceBuckets(s: InternalSeatBinding, nowMs: number): void {
    const info = sourceDisplayInfo(s.sourceKind);
    if (!info.isAssignedFeed) return;
    if (nowMs < s.sessionStartMs) return;

    const targetIndex = Math.floor((nowMs - s.sessionStartMs) / this.cfg.bucketMs);
    const isEligibleNow = s.lifecycle === "active";

    if (!s.currentBucket) {
      s.currentBucket = {
        bucketIndex: targetIndex,
        eligible: isEligibleNow,
        sawFrame: false,
        sawFaceFound: false,
        sawShouldersFound: false,
        sawLowLightActive: s.lowLightActive,
        sawStallOrError: false,
        sawFaceMissing: false,
        sawShouldersMissing: false,
      };
      return;
    }

    while (s.currentBucket.bucketIndex < targetIndex) {
      const finalized: NonNullable<InternalSeatBinding["currentBucket"]> = s.currentBucket;
      const usable =
        finalized.eligible &&
        finalized.sawFrame &&
        finalized.sawFaceFound &&
        finalized.sawShouldersFound &&
        !finalized.sawLowLightActive &&
        !finalized.sawStallOrError;

      let cellState: GuardianStripCellState;
      if (!finalized.eligible) {
        cellState = "inactive";
      } else if (usable) {
        cellState = "tracking";
      } else if (finalized.sawStallOrError || !finalized.sawFrame) {
        cellState = "stalled";
      } else if (finalized.sawFaceMissing && finalized.sawShouldersMissing) {
        cellState = "lost";
      } else if (finalized.sawLowLightActive && finalized.sawFaceFound && finalized.sawShouldersFound) {
        cellState = "low_light";
      } else if (finalized.sawFaceMissing || finalized.sawShouldersMissing) {
        cellState = "limited";
      } else {
        cellState = "checking";
      }

      s.completedBuckets.push({
        bucketIndex: finalized.bucketIndex,
        eligible: finalized.eligible,
        usable,
        state: cellState,
      });
      if (s.completedBuckets.length > this.cfg.signalStripBucketCount) {
        s.completedBuckets.splice(0, s.completedBuckets.length - this.cfg.signalStripBucketCount);
      }

      const nextIdx: number = finalized.bucketIndex + 1;
      s.currentBucket = {
        bucketIndex: nextIdx,
        eligible: isEligibleNow,
        sawFrame: false,
        sawFaceFound: false,
        sawShouldersFound: false,
        sawLowLightActive: s.lowLightActive,
        sawStallOrError: false,
        sawFaceMissing: false,
        sawShouldersMissing: false,
      };
    }

    // Keep current bucket eligibility aligned with active lifecycle
    if (!isEligibleNow) {
      s.currentBucket.eligible = false;
    }
  }

  private computeAvailability(s: InternalSeatBinding, nowMs: number): GuardianAvailabilitySummary {
    const info = sourceDisplayInfo(s.sourceKind);
    const lightingUnknown =
      s.lastFreshLumAtMs === null || nowMs - s.lastFreshLumAtMs > this.cfg.luminanceFreshnessMs;

    if (!info.isAssignedFeed || s.lifecycle === "unassigned" || s.lifecycle === "stopped") {
      return { state: "inactive", usable: 0, eligible: 0, pct: null, lightingUnknown };
    }

    const eligibleBuckets = s.completedBuckets.filter((b) => b.eligible);
    const recentEligible = eligibleBuckets.slice(-this.cfg.availabilityBucketCount);
    const eligibleCount = recentEligible.length;
    const usableCount = recentEligible.filter((b) => b.usable).length;

    if (eligibleCount < this.cfg.minAvailabilityBuckets) {
      return {
        state: "collecting",
        usable: usableCount,
        eligible: eligibleCount,
        pct: null,
        lightingUnknown,
      };
    }

    const pct = Math.round((usableCount / eligibleCount) * 100);
    return {
      state: "ready",
      usable: usableCount,
      eligible: eligibleCount,
      pct,
      lightingUnknown,
    };
  }

  private evaluateSeat(
    s: InternalSeatBinding,
    nowMs: number,
    wallMs: number,
  ): GuardianSeatSignalSnapshot {
    const info = sourceDisplayInfo(s.sourceKind);
    const reasons: string[] = [];

    // Lighting status (separate independent dimension)
    const lumFresh =
      s.lastFreshLumAtMs !== null && nowMs - s.lastFreshLumAtMs <= this.cfg.luminanceFreshnessMs;
    const lightingStatus: GuardianLightingStatus = s.lowLightActive
      ? "low_light"
      : lumFresh
        ? "normal"
        : "unknown";
    const lowLightDurationMs =
      s.lowLightActive && s.lowLightActivatedAtMs !== null
        ? Math.max(0, nowMs - s.lowLightActivatedAtMs)
        : 0;

    // Frame delivery dimension
    const frameAgeMs = s.lastFrameAtMs !== null ? Math.max(0, nowMs - s.lastFrameAtMs) : null;
    const isPlayback = s.sourceKind === "demo_clip" || s.sourceKind === "uploaded_file";

    let frameStatus: GuardianFrameDeliveryStatus = "inactive";
    let frameStatusLabel = "Inactive";
    if (s.sourceKind === "remote_telemetry") {
      frameStatus = "telemetry_only";
      frameStatusLabel = "Telemetry only";
    } else if (s.lifecycle === "track_ended") {
      frameStatus = "ended";
      frameStatusLabel = "Track ended";
    } else if (s.trackMuted) {
      frameStatus = "muted";
      frameStatusLabel = "Track muted";
    } else if (s.lifecycle === "active" && frameAgeMs !== null && frameAgeMs >= this.cfg.frameStallMs) {
      frameStatus = "stalled";
      frameStatusLabel = `Stalled (${formatSec(frameAgeMs)})`;
    } else if (s.lifecycle === "active" && frameAgeMs !== null) {
      frameStatus = isPlayback ? "playback_updating" : "updating";
      frameStatusLabel = isPlayback ? "Playback updating" : "Updating";
    } else if (s.lifecycle === "starting") {
      frameStatus = "checking";
      frameStatusLabel = "Checking";
    }

    // Individual face & shoulder detector dimensions
    const faceRunAgeMs = s.lastFaceRunAtMs !== null ? Math.max(0, nowMs - s.lastFaceRunAtMs) : null;
    const poseRunAgeMs = s.lastPoseRunAtMs !== null ? Math.max(0, nowMs - s.lastPoseRunAtMs) : null;
    const faceMissingMs =
      s.faceMissingSinceMs !== null ? Math.max(0, nowMs - s.faceMissingSinceMs) : 0;
    const shouldersMissingMs =
      s.shouldersMissingSinceMs !== null ? Math.max(0, nowMs - s.shouldersMissingSinceMs) : 0;

    let faceStatus: GuardianSignalDetailStatus = "unsupported";
    let shoulderStatus: GuardianSignalDetailStatus = "unsupported";

    if (info.isAssignedFeed) {
      if (s.faceFailedMessage) faceStatus = "failed";
      else if (faceRunAgeMs === null) faceStatus = "pending";
      else if (faceRunAgeMs >= this.cfg.analysisDelayMs) faceStatus = "delayed";
      else if (s.faceMissingSinceMs !== null) faceStatus = "missing";
      else if (s.lastFaceFoundAtMs !== null && nowMs - s.lastFaceFoundAtMs <= this.cfg.detectorFreshnessMs) {
        faceStatus = "available";
      } else faceStatus = "pending";

      if (s.poseFailedMessage) shoulderStatus = "failed";
      else if (poseRunAgeMs === null) shoulderStatus = "pending";
      else if (poseRunAgeMs >= this.cfg.analysisDelayMs) shoulderStatus = "delayed";
      else if (s.shouldersMissingSinceMs !== null) shoulderStatus = "missing";
      else if (
        s.lastShouldersFoundAtMs !== null &&
        nowMs - s.lastShouldersFoundAtMs <= this.cfg.detectorFreshnessMs
      ) {
        shoulderStatus = "available";
      } else shoulderStatus = "pending";
    }

    // Priority-ordered deterministic headline derivation
    let headlineCode: GuardianHeadlineCode = "unassigned";
    let headlineLabel = "Unassigned";
    let severity: GuardianSeverity = "neutral";
    let explanation = "No optical feed assigned to this seat.";
    let nextCheck = "Assign a live camera or demo feed from the monitor controls to observe this seat.";
    let activeIssueAnchorMs: number | null = null;

    if (s.sourceKind === "remote_telemetry") {
      headlineCode = "telemetry_only";
      headlineLabel = "Telemetry only";
      severity = "info";
      explanation =
        "Remote seat snapshots received, without video frame delivery or landmark verification.";
      nextCheck = "Verify the mobile node screen directly for camera framing and live status.";
    } else if (s.sourceKind === "synthetic_fallback" || s.sourceKind === "simulation") {
      headlineCode = "synthetic_sim";
      headlineLabel = s.sourceKind === "synthetic_fallback" ? "Synthetic fallback" : "Simulation";
      severity = "neutral";
      explanation = info.notice ?? "Simulated mode active; no live camera assigned.";
      nextCheck = "Switch to Live Camera or Demo CCTV to monitor real optical signal health.";
    } else if (s.lifecycle === "unassigned" || s.sourceKind === "none") {
      headlineCode = "unassigned";
      headlineLabel = "Unassigned";
      severity = "neutral";
    } else if (s.lifecycle === "stopped") {
      headlineCode = "stopped";
      headlineLabel = "Stopped";
      severity = "neutral";
      explanation = "Camera feed was deliberately stopped by the operator.";
      nextCheck = "Start the camera when ready to resume signal health verification.";
    } else if (s.lifecycle === "paused") {
      headlineCode = "paused";
      headlineLabel = "Paused";
      severity = "neutral";
      explanation = "Playback or capture is paused. Coverage clock is paused.";
      nextCheck = "Resume playback to continue verifying frame delivery and landmarks.";
    } else if (s.lifecycle === "suspended_hidden") {
      headlineCode = "suspended";
      headlineLabel = "Paused (tab hidden)";
      severity = "neutral";
      explanation = "Browser tab is hidden; Guardian evaluation is suspended and hidden time is not counted as downtime.";
      nextCheck = "Return this tab to the foreground to resume fresh checks.";
    } else if (s.lifecycle === "permission_denied") {
      headlineCode = "permission_denied";
      headlineLabel = "Permission denied";
      severity = "critical";
      activeIssueAnchorMs = s.lifecycleChangedAtMs;
      reasons.push("Camera permission denied");
      explanation = s.errorMessage ?? "Browser camera permission was denied.";
      nextCheck = "Grant camera access in browser site settings, then manually start the camera.";
    } else if (s.lifecycle === "track_ended") {
      headlineCode = "track_ended";
      headlineLabel = "Stream disconnected";
      severity = "critical";
      activeIssueAnchorMs = s.lifecycleChangedAtMs;
      reasons.push("Video track ended unexpectedly");
      explanation = "The active video track ended unexpectedly.";
      nextCheck = "Check the camera cable/device or screen-share window, then restart the feed manually.";
    } else if (s.lifecycle === "error") {
      headlineCode = "source_error";
      headlineLabel = "Source error";
      severity = "critical";
      activeIssueAnchorMs = s.lifecycleChangedAtMs;
      reasons.push(s.errorMessage ?? "Video source error");
      explanation = s.errorMessage ?? "The assigned video source reported an error.";
      nextCheck = "Inspect the source stream or switch to another verified input.";
    } else if (s.faceFailedMessage || s.poseFailedMessage) {
      headlineCode = "model_error";
      headlineLabel = "Analysis error";
      severity = "critical";
      activeIssueAnchorMs = s.issueStartedAtMs ?? nowMs;
      const failedName =
        s.faceFailedMessage && s.poseFailedMessage
          ? "Face & Pose detectors"
          : s.faceFailedMessage
            ? "Face detector"
            : "Pose detector";
      reasons.push(`${failedName} failed`);
      explanation = `${failedName} reported a runtime failure.`;
      nextCheck = "Use Retry AI Models in the monitor bar and verify WebGL/WASM availability.";
    } else if (s.lifecycle === "starting" || !s.hadAdvancingFrame) {
      const waitMs = Math.max(0, nowMs - s.lifecycleChangedAtMs);
      if (waitMs >= this.cfg.startupDelayMs) {
        headlineCode = "startup_delay";
        headlineLabel = "Startup delay";
        severity = "warning";
        activeIssueAnchorMs = s.lifecycleChangedAtMs;
        reasons.push(`No first frame after ${formatSec(waitMs)}`);
        explanation = `Waiting for the first advancing video frame (${formatSec(waitMs)} elapsed).`;
        nextCheck = "Confirm the camera is not busy in another app and that playback has started.";
      } else {
        headlineCode = "checking";
        headlineLabel = "Checking";
        severity = "info";
        explanation = "Waiting for fresh advancing video frames and detector runs.";
        nextCheck = "Hold briefly while initial frames and landmarks verify.";
      }
    } else if (frameAgeMs !== null && frameAgeMs >= this.cfg.frameStallMs) {
      headlineCode = "frames_stalled";
      headlineLabel = "Frames stalled";
      severity = "critical";
      activeIssueAnchorMs = (s.lastFrameAtMs ?? nowMs) + this.cfg.frameStallMs;
      s.hadTrackingOrSourceIssue = true;
      if (s.currentBucket) s.currentBucket.sawStallOrError = true;
      reasons.push(
        s.trackMuted
          ? `Video track muted (${formatSec(frameAgeMs)})`
          : `No advancing frames for ${formatSec(frameAgeMs)}`,
      );
      explanation = s.trackMuted
        ? `Video track is muted and frames stopped advancing ${formatSec(frameAgeMs)} ago (disconnect unconfirmed).`
        : `Video frames stopped advancing ${formatSec(frameAgeMs)} ago even if the HUD remains responsive.`;
      nextCheck = "Check whether the camera froze, muted, or paused, then click Recheck.";
    } else if (
      (faceRunAgeMs !== null && faceRunAgeMs >= this.cfg.analysisDelayMs) ||
      (poseRunAgeMs !== null && poseRunAgeMs >= this.cfg.analysisDelayMs) ||
      (s.lastFaceRunAtMs === null && nowMs - s.lifecycleChangedAtMs >= this.cfg.analysisDelayMs)
    ) {
      headlineCode = "analysis_delayed";
      headlineLabel = "Analysis delayed";
      severity = "warning";
      const delayedNames: string[] = [];
      if (faceRunAgeMs === null || faceRunAgeMs >= this.cfg.analysisDelayMs) delayedNames.push("Face");
      if (poseRunAgeMs === null || poseRunAgeMs >= this.cfg.analysisDelayMs) delayedNames.push("Pose");
      activeIssueAnchorMs = s.issueStartedAtMs ?? nowMs;
      s.hadTrackingOrSourceIssue = true;
      if (s.currentBucket) s.currentBucket.sawStallOrError = true;
      reasons.push(`${delayedNames.join(" & ")} analysis delayed`);
      explanation = `Video is advancing, but ${delayedNames.join(" & ")} inference has not completed a fresh run for over 2 s.`;
      nextCheck = "Verify MediaPipe model readiness and check browser CPU/GPU load.";
    } else if (
      s.bothMissingSinceMs !== null &&
      nowMs - s.bothMissingSinceMs >= this.cfg.trackingLostMs
    ) {
      headlineCode = "tracking_lost";
      headlineLabel = "Tracking lost";
      severity = "critical";
      activeIssueAnchorMs = s.bothMissingSinceMs;
      s.hadTrackingOrSourceIssue = true;
      reasons.push(`Face & shoulders missing for ${formatSec(nowMs - s.bothMissingSinceMs)}`);
      explanation = `${isPlayback ? "Playback" : "Video"} is updating. Both face and shoulder landmarks have been absent for ${formatSec(nowMs - s.bothMissingSinceMs)}.`;
      nextCheck = "Check the camera framing, look for obstructions, and verify the seat is within view.";
    } else if (
      s.eitherMissingSinceMs !== null &&
      nowMs - s.eitherMissingSinceMs >= this.cfg.trackingLimitedMs
    ) {
      headlineCode = "tracking_limited";
      headlineLabel = "Tracking limited";
      severity = "warning";
      activeIssueAnchorMs = s.eitherMissingSinceMs;
      s.hadTrackingOrSourceIssue = true;
      const missingFace = s.faceMissingSinceMs !== null;
      const missingShoulders = s.shouldersMissingSinceMs !== null;
      if (missingFace && !missingShoulders) {
        reasons.push(`Face missing for ${formatSec(faceMissingMs)} (shoulders available)`);
        explanation = `${isPlayback ? "Playback" : "Video"} is updating. Face landmarks have been missing for ${formatSec(faceMissingMs)}. Shoulder tracking is available.`;
      } else if (!missingFace && missingShoulders) {
        reasons.push(`Shoulders missing for ${formatSec(shouldersMissingMs)} (face available)`);
        explanation = `${isPlayback ? "Playback" : "Video"} is updating. Shoulder landmarks have been missing for ${formatSec(shouldersMissingMs)}. Face tracking is available.`;
      } else {
        reasons.push(`Face & shoulders absent for ${formatSec(nowMs - s.eitherMissingSinceMs)}`);
        explanation = `${isPlayback ? "Playback" : "Video"} is updating. Face and shoulder landmarks have been absent for ${formatSec(nowMs - s.eitherMissingSinceMs)}.`;
      }
      nextCheck = "Check the framing and look for anything blocking the view.";
    } else if (faceStatus === "available" && shoulderStatus === "available") {
      if (s.hadTrackingOrSourceIssue) {
        if (s.recoveryStreakStartMs === null) s.recoveryStreakStartMs = nowMs;
        const recMs = nowMs - s.recoveryStreakStartMs;
        if (recMs >= this.cfg.recoverySustainMs && !s.lowLightActive) {
          s.hadTrackingOrSourceIssue = false;
          s.recoveryStreakStartMs = null;
          headlineCode = "tracking";
          headlineLabel = "Tracking";
          severity = "ok";
          explanation = `${isPlayback ? "Playback" : "Video"} is updating with fresh face and shoulder evidence.`;
          nextCheck = "No action needed — continuous on-device evidence is healthy.";
        } else {
          headlineCode = "recovering";
          headlineLabel = "Recovering";
          severity = "info";
          explanation = s.lowLightActive
            ? "Face and shoulder landmarks returned, but the low-light warning is still active."
            : `Fresh face and shoulder tracking returned (${formatSec(recMs)} / 2 s stability check).`;
          nextCheck = s.lowLightActive
            ? "Improve ambient lighting so low-light clears cleanly."
            : "Hold steady for 2 continuous seconds to confirm stable tracking.";
        }
      } else {
        headlineCode = "tracking";
        headlineLabel = "Tracking";
        severity = "ok";
        explanation = `${isPlayback ? "Playback" : "Video"} is updating with fresh face and shoulder evidence.`;
        nextCheck = "No action needed — continuous on-device evidence is healthy.";
      }
    } else {
      headlineCode = "checking";
      headlineLabel = "Checking";
      severity = "info";
      explanation = "Collecting fresh face and shoulder runs before confirming live tracking.";
      nextCheck = "Wait for fresh detector cycles or click Recheck.";
    }

    // Independent simultaneous Low-Light reason (never hidden even when tracking is lost or healthy!)
    if (s.lowLightActive) {
      reasons.push(`Low light (${s.lastLumPct ?? "<30"}% for ${formatSec(lowLightDurationMs)})`);
      if (headlineCode === "tracking") {
        severity = "warning";
        nextCheck = "Increase ambient room lighting near this seat above 30% luminance.";
      }
    }

    if (activeIssueAnchorMs !== null) {
      if (s.issueStartedAtMs === null) s.issueStartedAtMs = activeIssueAnchorMs;
    } else if (headlineCode === "tracking" || headlineCode === "unassigned" || headlineCode === "stopped") {
      s.issueStartedAtMs = null;
    }

    s.headlineCode = headlineCode;

    // Evaluate pending Recheck strictly against evidence arriving AFTER recheck.startedAtMs
    if (s.recheck.status === "checking" && s.recheck.startedAtMs !== null) {
      const since = s.recheck.startedAtMs;
      const gotFreshFace = s.lastFaceRunAtMs !== null && s.lastFaceRunAtMs > since;
      const gotFreshPose = s.lastPoseRunAtMs !== null && s.lastPoseRunAtMs > since;
      const elapsed = nowMs - since;

      if (gotFreshFace && gotFreshPose) {
        if (faceStatus === "available" && shoulderStatus === "available" && !s.lowLightActive) {
          s.recheck = {
            status: "verified",
            startedAtMs: since,
            completedAtMs: nowMs,
            message: "Fresh face and shoulder evidence confirmed.",
          };
        } else {
          s.recheck = {
            status: "issue_persists",
            startedAtMs: since,
            completedAtMs: nowMs,
            message: reasons[0] ? `Checked: ${reasons[0]}.` : `Checked: ${headlineLabel}.`,
          };
        }
      } else if (elapsed >= this.cfg.recheckTimeoutMs) {
        s.recheck = {
          status: "timeout",
          startedAtMs: since,
          completedAtMs: nowMs,
          message: "Recheck timed out — no new face and pose evidence arrived within 4 s.",
        };
      }
    }

    const issueDurationMs =
      s.issueStartedAtMs !== null ? Math.max(0, nowMs - s.issueStartedAtMs) : 0;

    // Build fixed 60-cell (30s) strip padded on the left with unobserved cells
    const strip: GuardianStripCell[] = [];
    const padCount = Math.max(0, this.cfg.signalStripBucketCount - s.completedBuckets.length);
    for (let i = 0; i < padCount; i += 1) {
      strip.push({ bucketIndex: -padCount + i, eligible: false, usable: false, state: "unobserved" });
    }
    for (const cell of s.completedBuckets) {
      strip.push(cell);
    }

    return {
      seatId: s.seatId,
      generationId: s.generationId,
      sourceKind: s.sourceKind,
      sourceLabel: info.label,
      sourceNotice: s.privacyWireframeOverlay && info.isAssignedFeed
        ? `${info.notice ?? ""} Privacy wireframe display active over live inference.`
        : info.notice,
      isVerifiedLiveSource: info.isVerifiedLive,
      isAssignedFeed: info.isAssignedFeed,
      lifecycle: s.lifecycle,
      headlineCode,
      headlineLabel,
      severity,
      frameStatus,
      frameStatusLabel,
      faceStatus,
      faceMissingMs,
      shoulderStatus,
      shouldersMissingMs,
      lightingStatus,
      lowLightActive: s.lowLightActive,
      lowLightDurationMs,
      lastLuminancePct: lumFresh ? s.lastLumPct : null,
      issueDurationMs,
      lastReliableAtMs: s.lastReliableAtMs,
      lastReliableWallMs: s.lastReliableWallMs,
      lastRemoteReceiptWallMs: s.lastRemoteReceiptWallMs,
      reasons,
      explanation,
      nextCheck,
      availability: this.computeAvailability(s, nowMs),
      strip,
      recheck: { ...s.recheck },
      updatedAtMs: nowMs,
    };
  }

  private maybeLogTransition(
    s: InternalSeatBinding,
    prevCode: GuardianHeadlineCode,
    snap: GuardianSeatSignalSnapshot,
    nowMs: number,
    wallMs: number,
  ): void {
    if (prevCode === snap.headlineCode) return;
    // Skip noisy checking -> tracking initial startup log unless recovering from an issue
    const isRecovery = snap.headlineCode === "tracking" && prevCode === "recovering";
    const isSessionEnd = snap.headlineCode === "stopped" || snap.headlineCode === "unassigned";
    const summary = isRecovery
      ? "Visibility restored (2 s continuous tracking)"
      : snap.reasons[0]
        ? `${snap.headlineLabel} · ${snap.reasons[0]}`
        : snap.headlineLabel;

    this.pushTransition({
      seatId: s.seatId,
      wallMs,
      monotonicMs: nowMs,
      fromCode: prevCode,
      toCode: snap.headlineCode,
      summary,
      sourceKind: s.sourceKind,
      isRecovery,
      isSessionEnd,
    });
  }

  private pushTransition(entry: Omit<GuardianTransitionEntry, "id">): void {
    this.transitions = [
      { id: `GT-${this.transitionSeq++}`, ...entry },
      ...this.transitions,
    ].slice(0, this.cfg.maxTransitions);
  }

  getSeatSnapshots(nowMs = this.lastEvaluatedMs, wallMs = Date.now()): Record<string, GuardianSeatSignalSnapshot> {
    const out: Record<string, GuardianSeatSignalSnapshot> = {};
    for (const id of GUARDIAN_SEAT_IDS) {
      const s = this.getSeat(id, nowMs);
      out[id] = this.evaluateSeat(s, nowMs, wallMs);
    }
    return out;
  }

  getSummary(snapshots?: Record<string, GuardianSeatSignalSnapshot>): GuardianSignalSummary {
    const map = snapshots ?? this.getSeatSnapshots();
    const list = Object.values(map);

    let assignedCount = 0;
    let verifiedLiveAssigned = 0;
    let verifiedLiveTracking = 0;
    let limitedCount = 0;
    let lostOrStalledCount = 0;
    let lowLightCount = 0;
    let telemetryOnlyCount = 0;
    let playbackCount = 0;

    for (const s of list) {
      if (s.isAssignedFeed) assignedCount += 1;
      if (s.isVerifiedLiveSource) {
        verifiedLiveAssigned += 1;
        if (s.headlineCode === "tracking" && !s.lowLightActive) verifiedLiveTracking += 1;
      }
      if (s.sourceKind === "demo_clip" || s.sourceKind === "uploaded_file") playbackCount += 1;
      if (s.sourceKind === "remote_telemetry") telemetryOnlyCount += 1;
      if (s.lowLightActive) lowLightCount += 1;
      if (s.headlineCode === "tracking_limited" || s.headlineCode === "analysis_delayed" || s.headlineCode === "startup_delay") {
        limitedCount += 1;
      }
      if (
        s.headlineCode === "tracking_lost" ||
        s.headlineCode === "frames_stalled" ||
        s.headlineCode === "permission_denied" ||
        s.headlineCode === "track_ended" ||
        s.headlineCode === "source_error" ||
        s.headlineCode === "model_error"
      ) {
        lostOrStalledCount += 1;
      }
    }

    const issueCount = limitedCount + lostOrStalledCount + (limitedCount === 0 && lostOrStalledCount === 0 ? lowLightCount : 0);
    const unassignedCount = list.length - assignedCount;

    let headlineBadgeText = "No verified source";
    let headlineBadgeTone: GuardianSeverity = "neutral";

    if (lostOrStalledCount > 0) {
      headlineBadgeText = `${lostOrStalledCount} lost/stalled`;
      headlineBadgeTone = "critical";
    } else if (limitedCount > 0) {
      headlineBadgeText = `${limitedCount} limited`;
      headlineBadgeTone = "warning";
    } else if (lowLightCount > 0) {
      headlineBadgeText = `${lowLightCount} low light`;
      headlineBadgeTone = "warning";
    } else if (verifiedLiveAssigned > 0) {
      headlineBadgeText = `${verifiedLiveTracking}/${verifiedLiveAssigned} live ok`;
      headlineBadgeTone = verifiedLiveTracking === verifiedLiveAssigned ? "ok" : "info";
    } else if (playbackCount > 0) {
      headlineBadgeText = "Playback only";
      headlineBadgeTone = "info";
    } else if (telemetryOnlyCount > 0) {
      headlineBadgeText = "Telemetry only";
      headlineBadgeTone = "info";
    }

    return {
      assignedCount,
      unassignedCount,
      verifiedLiveAssigned,
      verifiedLiveTracking,
      issueCount,
      limitedCount,
      lostOrStalledCount,
      lowLightCount,
      telemetryOnlyCount,
      playbackCount,
      headlineBadgeText,
      headlineBadgeTone,
    };
  }

  getTransitions(): GuardianTransitionEntry[] {
    return this.transitions;
  }

  reset(nowMs = 0): void {
    this.transitions = [];
    this.activeBoundSeatId = null;
    this.hidden = false;
    this.lastEvaluatedMs = nowMs;
    this.generationSeq += 1;
    for (const id of GUARDIAN_SEAT_IDS) {
      this.seats.set(id, createEmptySeat(id, nowMs));
    }
  }
}
