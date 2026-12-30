import { ORACLE_CONFIG, type OracleConfig } from "./config";
import type {
  OracleClinicalEventMarker,
  OracleEvidenceLink,
  OracleEyeClosureEpisode,
  OracleFrozenReference,
  OracleGestureEpisode,
  OracleGestureZone,
  OracleLifecycleState,
  OracleMetricComparison,
  OracleMetricKey,
  OracleObservationInput,
  OracleQuarterSummary,
  OracleRangeMinutes,
  OracleScenarioTransition,
  OracleSeatOverviewState,
  OracleSeatSnapshot,
  OracleSecondBin,
  OracleSourceKind,
  OracleSustainedDirection,
  OracleTimeDomain,
} from "./types";
import type { SeatStatus } from "@/lib/types";

interface WorkingQuarter {
  quarterIndex: number;
  startMs: number;
  endMs: number;
  facialValues: number[];
  rollValues: number[];
  eyesClosed: boolean | null;
  eyesValid: boolean;
  phoneGuard: boolean | null;
  phoneGuardValid: boolean;
  slump: boolean | null;
  poseValid: boolean;
  gestureActive: boolean | null;
  gestureValid: boolean;
  gestureZones: Set<OracleGestureZone>;
  lowLight: boolean;
  luminanceKnown: boolean;
  operatorPaused: boolean;
  lastFrameId: number | null;
}

interface GestureMachineState {
  positiveRun: number;
  negativeRun: number;
  candidateOnsetMs: number | null;
  candidateOnsetSecIndex: number;
  candidateZones: Set<OracleGestureZone>;
  candidatePeakFacial: number | null;
  activeEpisode: OracleGestureEpisode | null;
  /** True after an unknown quarter occurred while an episode was active/unreleased. */
  interruptedWhileActive: boolean;
  lastProcessedQuarterIndex: number;
  nextEpisodeSeq: number;
}

interface EyeEpisodeTracker {
  activeStartMs: number | null;
  activeLastEndMs: number | null;
  activeInterrupted: boolean;
  lastProcessedQuarterIndex: number;
  nextSeq: number;
}

export function medianOf(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) * 0.5;
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export function formatTimeHM(wallMs: number): string {
  const d = new Date(wallMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatTimeHMS(wallMs: number): string {
  const d = new Date(wallMs);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function sourceLabelForKind(kind: OracleSourceKind): {
  label: string;
  isPlayback: boolean;
  isSynthetic: boolean;
  timeDomain: OracleTimeDomain;
} {
  switch (kind) {
    case "webcam":
      return { label: "Live webcam", isPlayback: false, isSynthetic: false, timeDomain: "monotonic" };
    case "screen_share":
      return { label: "Shared screen pixels", isPlayback: false, isSynthetic: false, timeDomain: "monotonic" };
    case "demo_clip":
      return { label: "Demo CCTV playback", isPlayback: true, isSynthetic: false, timeDomain: "media" };
    case "uploaded_file":
      return { label: "Uploaded clip playback", isPlayback: true, isSynthetic: false, timeDomain: "media" };
    case "simulation":
      return { label: "Ward simulation", isPlayback: false, isSynthetic: false, timeDomain: "monotonic" };
    case "remote_telemetry":
      return { label: "Remote telemetry only", isPlayback: false, isSynthetic: false, timeDomain: "monotonic" };
    case "synthetic_fallback":
      return { label: "Wireframe fallback (no camera)", isPlayback: false, isSynthetic: false, timeDomain: "monotonic" };
    case "synthetic_example":
      return { label: "Synthetic example", isPlayback: false, isSynthetic: true, timeDomain: "synthetic" };
    default:
      return { label: "Unassigned", isPlayback: false, isSynthetic: false, timeDomain: "monotonic" };
  }
}

/**
 * Pure, deterministic single-session longitudinal observation engine for WatchGuard Oracle.
 *
 * - Strictly half-open intervals `[start, end)` with 250ms quarters -> 1s bins.
 * - Bounded 600-second rolling ring buffer (`ORACLE_CONFIG.ringSeconds`).
 * - Fixed frozen `Session reference` per metric (never drifts toward later values).
 * - Zero look-ahead when evaluating historical cursors.
 * - Reused identically by both live camera/video observations and synthetic A3/B1 fixtures.
 */
export class OracleSessionEngine {
  readonly sessionKey: string;
  readonly seatId: string;
  readonly generationId: number;
  readonly sourceKind: OracleSourceKind;
  readonly cfg: OracleConfig;
  readonly sessionStartMs: number;
  readonly sessionStartWallMs: number;

  private lifecycle: OracleLifecycleState;
  private latestTimeMs: number;
  private latestWallMs: number | null = null;
  private lastValidInputTimeMs: number | null = null;
  private lastValidWallMs: number | null = null;
  private interruptedSinceMs: number | null = null;
  private lastFreshLumTimeMs: number | null = null;
  private lastFreshLumPct: number | null = null;

  /** Completed 1-second bins indexed by secIndex (bounded to cfg.ringSeconds). */
  private bins = new Map<number, OracleSecondBin>();
  private earliestSecIndex = 0;
  private highestCompletedSecIndex = -1;

  /** Short working buffer of quarters for the currently open second(s). */
  private openQuarters = new Map<number, WorkingQuarter>();
  private highestProcessedQuarterIndex = -1;

  /** Frozen per-metric session references (preserved even after 10m ring rolls past them). */
  private references: Record<OracleMetricKey, OracleFrozenReference | null> = {
    facial: null,
    roll: null,
    eyes: null,
  };
  /** Minimum secIndex allowed for new reference evaluation (advances on >60s interruption). */
  private referenceEligibleFromSecIndex = 0;

  private gestureState: GestureMachineState = {
    positiveRun: 0,
    negativeRun: 0,
    candidateOnsetMs: null,
    candidateOnsetSecIndex: 0,
    candidateZones: new Set(),
    candidatePeakFacial: null,
    activeEpisode: null,
    interruptedWhileActive: false,
    lastProcessedQuarterIndex: -1,
    nextEpisodeSeq: 1,
  };
  private gestureEpisodes: OracleGestureEpisode[] = [];

  private eyeTracker: EyeEpisodeTracker = {
    activeStartMs: null,
    activeLastEndMs: null,
    activeInterrupted: false,
    lastProcessedQuarterIndex: -1,
    nextSeq: 1,
  };
  private eyeEpisodes: OracleEyeClosureEpisode[] = [];

  private clinicalEvents: OracleClinicalEventMarker[] = [];
  private scenarioTransitions: OracleScenarioTransition[] = [];

  constructor(params: {
    sessionKey: string;
    seatId: string;
    generationId: number;
    sourceKind: OracleSourceKind;
    sessionStartMs: number;
    sessionStartWallMs: number;
    lifecycle?: OracleLifecycleState;
    cfg?: OracleConfig;
  }) {
    this.sessionKey = params.sessionKey;
    this.seatId = params.seatId;
    this.generationId = params.generationId;
    this.sourceKind = params.sourceKind;
    this.sessionStartMs = params.sessionStartMs;
    this.sessionStartWallMs = params.sessionStartWallMs;
    this.latestTimeMs = params.sessionStartMs;
    this.lifecycle = params.lifecycle ?? (params.sourceKind === "unassigned" ? "unassigned" : "active");
    this.cfg = params.cfg ?? ORACLE_CONFIG;
  }

  getLifecycle(): OracleLifecycleState {
    return this.lifecycle;
  }

  getRetainedBinCount(): number {
    return this.bins.size;
  }

  getHighestCompletedSecIndex(): number {
    return this.highestCompletedSecIndex;
  }

  /** Updates lifecycle without ever fabricating observations. */
  setLifecycle(next: OracleLifecycleState, nowMs: number) {
    if (this.lifecycle === next) return;
    if (next === "paused" || next === "suspended_hidden" || next === "stopped" || next === "interrupted") {
      // Flush any completed quarters up to nowMs and break active continuity cleanly
      this.flushCompletedQuartersBefore(nowMs);
      this.breakContinuityOnGap(nowMs, next === "paused" ? "paused" : "gap");
      if (next === "interrupted" && this.interruptedSinceMs === null) {
        this.interruptedSinceMs = nowMs;
      }
    } else if (next === "active") {
      if (
        this.interruptedSinceMs !== null &&
        nowMs - this.interruptedSinceMs > this.cfg.referenceResetGapMs
      ) {
        this.resetReferencesAfterLongInterruption(nowMs);
      }
      this.interruptedSinceMs = null;
    }
    this.lifecycle = next;
  }

  /** Records an actually observed scenario transition in ordinary 2D/3D simulation mode. */
  recordScenarioTransition(params: {
    timeMs: number;
    wallMs: number;
    status: SeatStatus;
    label: string;
  }) {
    this.latestTimeMs = Math.max(this.latestTimeMs, params.timeMs);
    this.latestWallMs = params.wallMs;
    this.scenarioTransitions.push({
      id: `SCEN-${this.scenarioTransitions.length + 1}`,
      timeMs: params.timeMs,
      wallMs: params.wallMs,
      status: params.status,
      label: params.label,
    });
    if (this.scenarioTransitions.length > this.cfg.maxMarkers) {
      this.scenarioTransitions.splice(0, this.scenarioTransitions.length - this.cfg.maxMarkers);
    }
  }

  /** Associates a genuinely accepted clinical alert/dispatch event with this session. */
  recordAcceptedClinicalEvent(params: {
    eventId: string;
    timeMs: number;
    wallMs: number;
    label: string;
    status?: SeatStatus;
  }) {
    if (this.clinicalEvents.some((e) => e.eventId === params.eventId)) return;
    const secIndex = Math.max(0, Math.floor((params.timeMs - this.sessionStartMs) / 1000));
    this.clinicalEvents.push({
      id: `EV-${params.eventId}`,
      eventId: params.eventId,
      timeMs: params.timeMs,
      secIndex,
      wallMs: params.wallMs,
      label: params.label,
      status: params.status,
    });
    if (this.clinicalEvents.length > this.cfg.maxMarkers) {
      this.clinicalEvents.splice(0, this.clinicalEvents.length - this.cfg.maxMarkers);
    }
  }

  /**
   * Independent watchdog tick: detects missing usable input without relying on new callbacks.
   * Marks channel interrupted after `cfg.interruptionTimeoutMs` (2 s) while active.
   */
  tickWatchdog(nowMs: number): boolean {
    if (this.sourceKind === "unassigned" || this.sourceKind === "remote_telemetry" || this.sourceKind === "simulation" || this.sourceKind === "synthetic_fallback") {
      return false;
    }
    if (this.lifecycle !== "active" && this.lifecycle !== "interrupted") {
      return false;
    }
    if (nowMs > this.latestTimeMs) {
      this.flushCompletedQuartersBefore(nowMs);
    }
    const referenceLast = this.lastValidInputTimeMs ?? this.sessionStartMs;
    const age = nowMs - referenceLast;
    if (age >= this.cfg.interruptionTimeoutMs) {
      if (this.lifecycle !== "interrupted") {
        this.lifecycle = "interrupted";
        this.interruptedSinceMs = referenceLast + this.cfg.interruptionTimeoutMs;
        this.breakContinuityOnGap(nowMs, "gap");
        return true;
      }
    }
    return false;
  }

  /**
   * Ingests one observation derived from a distinct fresh camera/video/fixture frame.
   * Rejects wrong-generation, out-of-order, or non-optical-source callbacks.
   */
  ingestObservation(input: OracleObservationInput): boolean {
    if (input.seatId !== this.seatId || input.generationId !== this.generationId) {
      return false;
    }
    if (
      this.sourceKind === "unassigned" ||
      this.sourceKind === "remote_telemetry" ||
      this.sourceKind === "simulation" ||
      this.sourceKind === "synthetic_fallback"
    ) {
      return false;
    }
    if (this.lifecycle === "paused" || this.lifecycle === "suspended_hidden" || this.lifecycle === "stopped") {
      return false;
    }

    const relMs = input.timeMs - this.sessionStartMs;
    if (!Number.isFinite(relMs) || relMs < 0) return false;

    // Reject out-of-order timestamps that jump backward into an already-finalized quarter
    const qIdx = Math.floor(relMs / this.cfg.quarterMs);
    if (qIdx < this.highestProcessedQuarterIndex) {
      return false;
    }

    // Check continuous interruption > 60s before accepting resumed data
    if (
      this.lastValidInputTimeMs !== null &&
      input.timeMs - this.lastValidInputTimeMs > this.cfg.referenceResetGapMs
    ) {
      this.flushCompletedQuartersBefore(input.timeMs);
      this.resetReferencesAfterLongInterruption(input.timeMs);
    }

    // Flush any earlier quarters strictly before qIdx
    this.flushCompletedQuartersUpToIndex(qIdx - 1, input.wallMs);

    // Track fresh luminance (never cached startup defaults)
    if (input.luminanceFresh && typeof input.luminancePct === "number" && Number.isFinite(input.luminancePct)) {
      this.lastFreshLumTimeMs = input.timeMs;
      this.lastFreshLumPct = input.luminancePct;
    }
    const lumFreshNow =
      this.lastFreshLumTimeMs !== null &&
      input.timeMs - this.lastFreshLumTimeMs <= this.cfg.luminanceFreshnessMs;
    const isLowLightNow =
      lumFreshNow && this.lastFreshLumPct !== null && this.lastFreshLumPct < this.cfg.lowLightPctThreshold;

    let q = this.openQuarters.get(qIdx);
    if (!q) {
      q = {
        quarterIndex: qIdx,
        startMs: this.sessionStartMs + qIdx * this.cfg.quarterMs,
        endMs: this.sessionStartMs + (qIdx + 1) * this.cfg.quarterMs,
        facialValues: [],
        rollValues: [],
        eyesClosed: null,
        eyesValid: false,
        phoneGuard: null,
        phoneGuardValid: false,
        slump: null,
        poseValid: false,
        gestureActive: null,
        gestureValid: false,
        gestureZones: new Set(),
        lowLight: false,
        luminanceKnown: false,
        operatorPaused: false,
        lastFrameId: null,
      };
      this.openQuarters.set(qIdx, q);
    }

    // Ignore duplicate frameId within the same quarter so repeated HUD draws never add weight
    if (input.frameId !== undefined && q.lastFrameId === input.frameId) {
      return false;
    }
    if (input.frameId !== undefined) q.lastFrameId = input.frameId;

    if (lumFreshNow) {
      q.luminanceKnown = true;
      if (isLowLightNow) q.lowLight = true;
    }

    let anyUsableObservation = false;

    // Face-derived channels (require fresh face run + detected face)
    if (input.faceRan && input.faceDetected) {
      // Facial expression index requires actual face blendshapes
      if (
        input.hasFaceBlendshapes &&
        typeof input.facialIndex === "number" &&
        Number.isFinite(input.facialIndex) &&
        input.facialIndex >= 0 &&
        input.facialIndex <= 100
      ) {
        q.facialValues.push(input.facialIndex);
        anyUsableObservation = true;
      }

      // Lateral head roll & eye closure require valid eye landmarks
      if (input.hasValidEyeLandmarks) {
        if (
          typeof input.headRollDeg === "number" &&
          Number.isFinite(input.headRollDeg) &&
          input.headRollDeg >= 0 &&
          input.headRollDeg <= 90
        ) {
          q.rollValues.push(input.headRollDeg);
          anyUsableObservation = true;
        }
        if (typeof input.isEyesClosed === "boolean") {
          q.eyesClosed = input.isEyesClosed;
          q.eyesValid = true;
          anyUsableObservation = true;
        }
        if (typeof input.isPhoneLookdownGuard === "boolean") {
          q.phoneGuard = input.isPhoneLookdownGuard;
          q.phoneGuardValid = true;
        }
      }
    }

    // Pose-derived channels (require fresh pose run — NEVER reused alternating ticks!)
    if (input.poseRan && input.poseDetected) {
      q.poseValid = true;
      anyUsableObservation = true;
      if (typeof input.severeBodySlump === "boolean") {
        q.slump = input.severeBodySlump;
      }
      if (typeof input.gestureDetected === "boolean") {
        q.gestureValid = true;
        q.gestureActive = input.gestureDetected;
        if (input.gestureDetected && Array.isArray(input.gestureZones)) {
          for (const z of input.gestureZones) q.gestureZones.add(z);
        }
      }
    }

    this.latestTimeMs = Math.max(this.latestTimeMs, input.timeMs);
    this.latestWallMs = input.wallMs;

    if (anyUsableObservation) {
      this.lastValidInputTimeMs = input.timeMs;
      this.lastValidWallMs = input.wallMs;
      this.interruptedSinceMs = null;
      if (this.lifecycle === "interrupted") {
        this.lifecycle = "active";
      }
    }

    if (input.acceptedEventId && input.acceptedEventLabel) {
      this.recordAcceptedClinicalEvent({
        eventId: input.acceptedEventId,
        timeMs: input.timeMs,
        wallMs: input.wallMs,
        label: input.acceptedEventLabel,
        status: input.acceptedStatus,
      });
    }

    return true;
  }

  /**
   * Explicitly finalizes all open quarters strictly before `endExclusiveMs`
   * (useful at the end of deterministic fixture feeds like 14:30:00).
   */
  flushUpTo(endExclusiveMs: number, wallMs?: number) {
    const relMs = Math.max(0, endExclusiveMs - this.sessionStartMs);
    const lastClosedQuarter = Math.floor(relMs / this.cfg.quarterMs) - 1;
    this.flushCompletedQuartersUpToIndex(lastClosedQuarter, wallMs ?? this.sessionStartWallMs + relMs);
    this.latestTimeMs = Math.max(this.latestTimeMs, endExclusiveMs);
    if (wallMs !== undefined) this.latestWallMs = wallMs;
  }

  private resetReferencesAfterLongInterruption(nowMs: number) {
    const nextSec = Math.max(0, Math.ceil((nowMs - this.sessionStartMs) / 1000));
    this.references = { facial: null, roll: null, eyes: null };
    this.referenceEligibleFromSecIndex = nextSec;
  }

  private breakContinuityOnGap(nowMs: number, _reason: "paused" | "gap") {
    // Break active eye-closure episode as incomplete
    if (this.eyeTracker.activeStartMs !== null) {
      const endMs = this.eyeTracker.activeLastEndMs ?? nowMs;
      const dur = Math.max(0.25, round1((endMs - this.eyeTracker.activeStartMs) / 1000));
      this.eyeEpisodes.push({
        id: `EYE-${this.eyeTracker.nextSeq++}`,
        startMs: this.eyeTracker.activeStartMs,
        endMs,
        durationSec: dur,
        incomplete: true,
      });
      this.trimEyeEpisodes();
      this.eyeTracker.activeStartMs = null;
      this.eyeTracker.activeLastEndMs = null;
      this.eyeTracker.activeInterrupted = false;
    }

    // Unknown interval breaks gesture continuity: cannot confirm release!
    this.gestureState.positiveRun = 0;
    this.gestureState.negativeRun = 0;
    this.gestureState.candidateOnsetMs = null;
    this.gestureState.candidateZones.clear();
    this.gestureState.candidatePeakFacial = null;
    if (this.gestureState.activeEpisode) {
      this.gestureState.interruptedWhileActive = true;
      this.gestureState.activeEpisode.continuationUncertain = true;
    }
  }

  private flushCompletedQuartersBefore(nowMs: number) {
    const relMs = Math.max(0, nowMs - this.sessionStartMs);
    const currentQ = Math.floor(relMs / this.cfg.quarterMs);
    this.flushCompletedQuartersUpToIndex(currentQ - 1, this.sessionStartWallMs + relMs);
  }

  private flushCompletedQuartersUpToIndex(targetMaxQuarter: number, wallRefMs: number) {
    if (targetMaxQuarter <= this.highestProcessedQuarterIndex) return;

    // Collect open quarters <= targetMaxQuarter in ascending order
    const readyIndices = Array.from(this.openQuarters.keys())
      .filter((idx) => idx <= targetMaxQuarter)
      .sort((a, b) => a - b);

    // Group finalized quarters by second
    const touchedSeconds = new Set<number>();

    for (const qIdx of readyIndices) {
      const wq = this.openQuarters.get(qIdx)!;
      this.openQuarters.delete(qIdx);

      // If there is a missing gap between highestProcessedQuarterIndex and qIdx, break continuity!
      if (this.highestProcessedQuarterIndex >= 0 && qIdx > this.highestProcessedQuarterIndex + 1) {
        this.breakContinuityOnGap(wq.startMs, "gap");
      }

      const summary = this.finalizeQuarter(wq);
      this.processQuarterForEpisodes(summary);
      this.highestProcessedQuarterIndex = qIdx;

      const secIdx = Math.floor(qIdx / this.cfg.quartersPerSecond);
      touchedSeconds.add(secIdx);
      this.addQuarterToSecondBin(secIdx, summary, wq.operatorPaused);
    }

    // If targetMaxQuarter moved past the last ready quarter, record the empty gap for continuity
    if (targetMaxQuarter > this.highestProcessedQuarterIndex) {
      if (this.highestProcessedQuarterIndex >= 0) {
        const gapStartMs =
          this.sessionStartMs + (this.highestProcessedQuarterIndex + 1) * this.cfg.quarterMs;
        this.breakContinuityOnGap(gapStartMs, "gap");
      }
      this.highestProcessedQuarterIndex = targetMaxQuarter;
    }

    // Finalize any 1-second bin whose 4th quarter (4*s + 3) <= targetMaxQuarter
    const newHighestCompletedSec = Math.floor((targetMaxQuarter + 1) / this.cfg.quartersPerSecond) - 1;
    if (newHighestCompletedSec > this.highestCompletedSecIndex) {
      const prevHighest = this.highestCompletedSecIndex;
      this.highestCompletedSecIndex = newHighestCompletedSec;

      // Trim ring buffer strictly to cfg.ringSeconds completed seconds
      const minKeepSec = Math.max(0, this.highestCompletedSecIndex - this.cfg.ringSeconds + 1);
      if (minKeepSec > this.earliestSecIndex) {
        for (const key of this.bins.keys()) {
          if (key < minKeepSec) this.bins.delete(key);
        }
        this.earliestSecIndex = minKeepSec;
        this.trimHorizonArtifacts(minKeepSec);
      }

      // Evaluate frozen Session references at 1-second steps (per metric, once only!)
      const evalStart = Math.max(prevHighest + 1, this.referenceEligibleFromSecIndex + this.cfg.windowSeconds - 1);
      for (let endSecInclusive = evalStart; endSecInclusive <= this.highestCompletedSecIndex; endSecInclusive++) {
        const endExclusive = endSecInclusive + 1;
        this.tryFreezeReference("facial", endExclusive);
        this.tryFreezeReference("roll", endExclusive);
        this.tryFreezeReference("eyes", endExclusive);
      }
    }

    // Avoid unused parameter warning
    void wallRefMs;
    void touchedSeconds;
  }

  private finalizeQuarter(wq: WorkingQuarter): OracleQuarterSummary {
    const facialValid = wq.facialValues.length > 0 && !wq.lowLight;
    const rollValid = wq.rollValues.length > 0 && !wq.lowLight;
    const eyesValid = wq.eyesValid && !wq.lowLight;
    const poseValid = wq.poseValid && !wq.lowLight;
    const gestureValid = wq.gestureValid && !wq.lowLight;

    return {
      quarterIndex: wq.quarterIndex,
      startMs: wq.startMs,
      endMs: wq.endMs,
      facialValue: facialValid ? round1(medianOf(wq.facialValues)) : null,
      facialValid,
      rollValue: rollValid ? round1(medianOf(wq.rollValues)) : null,
      rollValid,
      eyesClosed: eyesValid ? wq.eyesClosed : null,
      eyesValid,
      phoneGuard: wq.phoneGuardValid ? wq.phoneGuard : null,
      phoneGuardValid: wq.phoneGuardValid,
      slump: poseValid ? wq.slump : null,
      poseValid,
      gestureActive: gestureValid ? wq.gestureActive : null,
      gestureValid,
      gestureZones: Array.from(wq.gestureZones),
      lowLight: wq.lowLight,
      luminanceKnown: wq.luminanceKnown,
    };
  }

  private addQuarterToSecondBin(
    secIndex: number,
    q: OracleQuarterSummary,
    operatorPaused: boolean,
  ) {
    let bin = this.bins.get(secIndex);
    if (!bin) {
      bin = {
        secIndex,
        startMs: this.sessionStartMs + secIndex * 1000,
        endMs: this.sessionStartMs + (secIndex + 1) * 1000,
        wallMs: this.sessionStartWallMs + secIndex * 1000,
        facialComplete: false,
        facialPartialCount: 0,
        facialMedian: null,
        rollComplete: false,
        rollPartialCount: 0,
        rollMedian: null,
        eyesComplete: false,
        eyesPartialCount: 0,
        eyesClosedSec: 0,
        poseValidCount: 0,
        slumpActive: false,
        phoneGuardActive: false,
        lowLightExcluded: false,
        luminanceKnown: false,
        operatorPaused: false,
      };
      this.bins.set(secIndex, bin);
    }

    // Track per-second scalar arrays on a temporary non-enumerable symbol-free map? Even simpler:
    // Use an internal scratch map for active seconds, or compute running values cleanly.
    this.accumulateQuarterIntoBin(bin, q, operatorPaused);
  }

  /** Small scratch map holding quarter scalars ONLY for seconds still accumulating (<= 2 entries). */
  private secScratch = new Map<number, { facials: number[]; rolls: number[] }>();

  private accumulateQuarterIntoBin(
    bin: OracleSecondBin,
    q: OracleQuarterSummary,
    operatorPaused: boolean,
  ) {
    let scratch = this.secScratch.get(bin.secIndex);
    if (!scratch) {
      scratch = { facials: [], rolls: [] };
      this.secScratch.set(bin.secIndex, scratch);
      // Prune stale scratch entries older than 3 seconds
      for (const k of this.secScratch.keys()) {
        if (k < bin.secIndex - 3) this.secScratch.delete(k);
      }
    }

    if (q.lowLight) bin.lowLightExcluded = true;
    if (q.luminanceKnown) bin.luminanceKnown = true;
    if (operatorPaused) bin.operatorPaused = true;
    if (q.phoneGuardValid && q.phoneGuard) bin.phoneGuardActive = true;
    if (q.poseValid) {
      bin.poseValidCount += 1;
      if (q.slump) bin.slumpActive = true;
    }

    if (q.facialValid && q.facialValue !== null) {
      scratch.facials.push(q.facialValue);
      bin.facialPartialCount = scratch.facials.length;
      bin.facialMedian = round1(medianOf(scratch.facials));
      bin.facialComplete = bin.facialPartialCount === this.cfg.quartersPerSecond && !bin.lowLightExcluded;
    }
    if (q.rollValid && q.rollValue !== null) {
      scratch.rolls.push(q.rollValue);
      bin.rollPartialCount = scratch.rolls.length;
      bin.rollMedian = round1(medianOf(scratch.rolls));
      bin.rollComplete = bin.rollPartialCount === this.cfg.quartersPerSecond && !bin.lowLightExcluded;
    }
    if (q.eyesValid) {
      bin.eyesPartialCount += 1;
      if (q.eyesClosed) {
        bin.eyesClosedSec = Math.round((bin.eyesClosedSec + this.cfg.quarterMs / 1000) * 4) / 4;
      }
      bin.eyesComplete = bin.eyesPartialCount === this.cfg.quartersPerSecond && !bin.lowLightExcluded;
    }
  }

  private processQuarterForEpisodes(q: OracleQuarterSummary) {
    // 1. Eye closure episode tracker (requires continuous valid eye quarters)
    const et = this.eyeTracker;
    if (!q.eyesValid) {
      if (et.activeStartMs !== null) {
        const endMs = et.activeLastEndMs ?? q.startMs;
        this.eyeEpisodes.push({
          id: `EYE-${et.nextSeq++}`,
          startMs: et.activeStartMs,
          endMs,
          durationSec: Math.max(0.25, round1((endMs - et.activeStartMs) / 1000)),
          incomplete: true,
        });
        this.trimEyeEpisodes();
        et.activeStartMs = null;
        et.activeLastEndMs = null;
        et.activeInterrupted = false;
      }
    } else if (q.eyesClosed) {
      if (et.activeStartMs === null) {
        et.activeStartMs = q.startMs;
        et.activeLastEndMs = q.endMs;
        et.activeInterrupted = false;
      } else {
        et.activeLastEndMs = q.endMs;
      }
    } else if (et.activeStartMs !== null) {
      const endMs = et.activeLastEndMs ?? q.startMs;
      this.eyeEpisodes.push({
        id: `EYE-${et.nextSeq++}`,
        startMs: et.activeStartMs,
        endMs,
        durationSec: Math.max(0.25, round1((endMs - et.activeStartMs) / 1000)),
        incomplete: et.activeInterrupted,
      });
      this.trimEyeEpisodes();
      et.activeStartMs = null;
      et.activeLastEndMs = null;
      et.activeInterrupted = false;
    }
    et.lastProcessedQuarterIndex = q.quarterIndex;

    // 2. Gesture episode state machine
    // - Confirm after >= 2 consecutive valid positive quarters (0.5 s)
    // - Rearm after >= 4 consecutive valid negative quarters (1.0 s)
    // - Unknown quarter interrupts continuity, NEVER confirms release, marks continuation uncertain
    const gs = this.gestureState;
    if (!q.gestureValid) {
      gs.positiveRun = 0;
      gs.negativeRun = 0;
      gs.candidateOnsetMs = null;
      gs.candidateZones.clear();
      gs.candidatePeakFacial = null;
      if (gs.activeEpisode) {
        gs.interruptedWhileActive = true;
        gs.activeEpisode.continuationUncertain = true;
      }
    } else if (q.gestureActive) {
      gs.negativeRun = 0;
      if (gs.activeEpisode) {
        // Still inside the same already-confirmed episode (never manufacture a 2nd episode!)
        gs.activeEpisode.endMs = q.endMs;
        gs.activeEpisode.endSecIndex = Math.floor(q.quarterIndex / this.cfg.quartersPerSecond);
        for (const z of q.gestureZones) {
          if (!gs.activeEpisode.zones.includes(z)) gs.activeEpisode.zones.push(z);
        }
        if (q.facialValue !== null) {
          gs.activeEpisode.peakFacialIndex =
            gs.activeEpisode.peakFacialIndex === null
              ? q.facialValue
              : Math.max(gs.activeEpisode.peakFacialIndex, q.facialValue);
        }
        if (gs.interruptedWhileActive) {
          gs.activeEpisode.continuationUncertain = true;
        }
      } else {
        // Building toward confirmation
        if (gs.positiveRun === 0) {
          gs.candidateOnsetMs = q.startMs;
          gs.candidateOnsetSecIndex = Math.floor(q.quarterIndex / this.cfg.quartersPerSecond);
          gs.candidateZones.clear();
          gs.candidatePeakFacial = q.facialValue;
        }
        gs.positiveRun += 1;
        for (const z of q.gestureZones) gs.candidateZones.add(z);
        if (q.facialValue !== null) {
          gs.candidatePeakFacial =
            gs.candidatePeakFacial === null
              ? q.facialValue
              : Math.max(gs.candidatePeakFacial, q.facialValue);
        }
        if (gs.positiveRun >= this.cfg.gestureConfirmQuarters && gs.candidateOnsetMs !== null) {
          const ep: OracleGestureEpisode = {
            id: `GEST-${gs.nextEpisodeSeq++}`,
            onsetMs: gs.candidateOnsetMs,
            onsetSecIndex: gs.candidateOnsetSecIndex,
            confirmationMs: q.endMs,
            confirmationSecIndex: Math.floor(q.quarterIndex / this.cfg.quartersPerSecond),
            endMs: q.endMs,
            endSecIndex: Math.floor(q.quarterIndex / this.cfg.quartersPerSecond),
            zones: Array.from(gs.candidateZones),
            continuationUncertain: false,
            active: true,
            peakFacialIndex: gs.candidatePeakFacial,
          };
          this.gestureEpisodes.push(ep);
          if (this.gestureEpisodes.length > this.cfg.maxEpisodes) {
            this.gestureEpisodes.splice(0, this.gestureEpisodes.length - this.cfg.maxEpisodes);
          }
          gs.activeEpisode = ep;
          gs.interruptedWhileActive = false;
        }
      }
    } else {
      // Valid negative quarter
      gs.positiveRun = 0;
      gs.candidateOnsetMs = null;
      gs.candidateZones.clear();
      gs.candidatePeakFacial = null;
      if (gs.activeEpisode) {
        gs.negativeRun += 1;
        if (gs.negativeRun >= this.cfg.gestureRearmQuarters) {
          gs.activeEpisode.active = false;
          gs.activeEpisode = null;
          gs.interruptedWhileActive = false;
          gs.negativeRun = 0;
        }
      }
    }
    gs.lastProcessedQuarterIndex = q.quarterIndex;
  }

  private trimEyeEpisodes() {
    if (this.eyeEpisodes.length > this.cfg.maxEpisodes) {
      this.eyeEpisodes.splice(0, this.eyeEpisodes.length - this.cfg.maxEpisodes);
    }
  }

  private trimHorizonArtifacts(minKeepSecIndex: number) {
    const minMs = this.sessionStartMs + minKeepSecIndex * 1000;
    this.gestureEpisodes = this.gestureEpisodes.filter(
      (ep) => ep.endMs >= minMs || ep.active,
    );
    this.eyeEpisodes = this.eyeEpisodes.filter((ep) => ep.endMs >= minMs);
    this.clinicalEvents = this.clinicalEvents.filter((ev) => ev.secIndex >= minKeepSecIndex);
  }

  /** Evaluates one 60-second window `[startSec, endSec)` strictly from retained completed bins. */
  private computeWindowStat(
    metric: OracleMetricKey,
    startSec: number,
    endSec: number,
  ): {
    expired: boolean;
    validSeconds: number;
    value: number | null;
    proportion: number | null;
    lightingUnknown: boolean;
  } {
    if (startSec < this.earliestSecIndex) {
      return {
        expired: true,
        validSeconds: 0,
        value: null,
        proportion: null,
        lightingUnknown: false,
      };
    }

    const scalars: number[] = [];
    let closedSum = 0;
    let validSeconds = 0;
    let anyLightingUnknown = false;

    for (let s = startSec; s < endSec; s++) {
      const bin = this.bins.get(s);
      if (!bin) continue;
      if (metric === "facial" && bin.facialComplete && bin.facialMedian !== null) {
        scalars.push(bin.facialMedian);
        validSeconds += 1;
        if (!bin.luminanceKnown) anyLightingUnknown = true;
      } else if (metric === "roll" && bin.rollComplete && bin.rollMedian !== null) {
        scalars.push(bin.rollMedian);
        validSeconds += 1;
        if (!bin.luminanceKnown) anyLightingUnknown = true;
      } else if (metric === "eyes" && bin.eyesComplete) {
        closedSum += bin.eyesClosedSec;
        validSeconds += 1;
        if (!bin.luminanceKnown) anyLightingUnknown = true;
      }
    }

    if (validSeconds < this.cfg.minValidSecondsPerWindow) {
      return {
        expired: false,
        validSeconds,
        value: null,
        proportion: null,
        lightingUnknown: anyLightingUnknown,
      };
    }

    if (metric === "eyes") {
      const val = round1(closedSum);
      return {
        expired: false,
        validSeconds,
        value: val,
        proportion: validSeconds > 0 ? val / validSeconds : 0,
        lightingUnknown: anyLightingUnknown,
      };
    }

    return {
      expired: false,
      validSeconds,
      value: round1(medianOf(scalars)),
      proportion: null,
      lightingUnknown: anyLightingUnknown,
    };
  }

  private tryFreezeReference(metric: OracleMetricKey, endSecExclusive: number) {
    if (this.references[metric] !== null) return;
    const startSec = endSecExclusive - this.cfg.windowSeconds;
    if (startSec < this.referenceEligibleFromSecIndex) return;
    const stat = this.computeWindowStat(metric, startSec, endSecExclusive);
    if (!stat.expired && stat.value !== null && stat.validSeconds >= this.cfg.minValidSecondsPerWindow) {
      this.references[metric] = {
        metric,
        startSecIndex: startSec,
        endSecIndex: endSecExclusive,
        startMs: this.sessionStartMs + startSec * 1000,
        endMs: this.sessionStartMs + endSecExclusive * 1000,
        startWallMs: this.sessionStartWallMs + startSec * 1000,
        endWallMs: this.sessionStartWallMs + endSecExclusive * 1000,
        validSeconds: stat.validSeconds,
        windowSeconds: this.cfg.windowSeconds,
        value: stat.value,
        proportion: stat.proportion,
        lightingUnknown: stat.lightingUnknown,
      };
    }
  }

  /**
   * Computes a complete, zero-look-ahead read-only snapshot at `cursorMs` (defaults to latest).
   * If `cursorMs < latestTimeMs`, only reference data and completed seconds `< cursorSec` are used!
   */
  buildSnapshot(opts?: {
    rangeMinutes?: OracleRangeMinutes;
    cursorMs?: number | null;
    nowMs?: number;
  }): OracleSeatSnapshot {
    const rangeMinutes = opts?.rangeMinutes ?? 10;
    const info = sourceLabelForKind(this.sourceKind);
    const maxCursorMs = this.latestTimeMs;
    const isViewingHistory =
      typeof opts?.cursorMs === "number" && opts.cursorMs < maxCursorMs - 50;
    const effectiveCursorMs = isViewingHistory
      ? Math.max(this.sessionStartMs, Math.min(maxCursorMs, opts!.cursorMs!))
      : maxCursorMs;

    // Completed 1-second bins available strictly before effectiveCursorMs:
    // At 14:20:59 (rel 59s), cursorSecExclusive = 59 (seconds 0..58 -> 59s -> no 60s window yet).
    // At 14:21:00 (rel 60s), cursorSecExclusive = 60 (seconds 0..59 -> 60s -> first reference freezes!).
    const relCursorMs = Math.max(0, effectiveCursorMs - this.sessionStartMs);
    const cursorSecExclusive = Math.min(
      this.highestCompletedSecIndex + 1,
      Math.floor(relCursorMs / 1000),
    );
    const rangeSec = rangeMinutes * 60;
    const displayStartSec = Math.max(this.earliestSecIndex, cursorSecExclusive - rangeSec);

    // Filter completed 1-second bins inside [displayStartSec, cursorSecExclusive)
    const chartBins: OracleSecondBin[] = [];
    let observedValidSeconds = 0;
    for (let s = displayStartSec; s < cursorSecExclusive; s++) {
      const bin = this.bins.get(s);
      if (bin) {
        chartBins.push(bin);
        if (bin.facialComplete || bin.rollComplete || bin.eyesComplete) {
          observedValidSeconds += 1;
        }
      }
    }

    // Per-metric comparison strictly up to cursorSecExclusive (ZERO look-ahead!)
    const facialComp = this.evaluateMetricAt("facial", cursorSecExclusive);
    const rollComp = this.evaluateMetricAt("roll", cursorSecExclusive);
    const eyesComp = this.evaluateMetricAt("eyes", cursorSecExclusive);

    // Gesture episodes: onset inside displayed range AND confirmed at or before effectiveCursorMs!
    const displayStartMs = this.sessionStartMs + displayStartSec * 1000;
    const gesturesInRange = this.gestureEpisodes
      .filter(
        (ep) =>
          ep.onsetMs >= displayStartMs &&
          ep.onsetMs < effectiveCursorMs &&
          ep.confirmationMs <= effectiveCursorMs,
      )
      .map((ep) => ({
        ...ep,
        endMs: Math.min(ep.endMs, effectiveCursorMs),
        active: ep.active && !isViewingHistory,
      }));

    // Eye closure episodes overlapping displayed range (clamped to effectiveCursorMs)
    const allEyeEpisodes: OracleEyeClosureEpisode[] = [...this.eyeEpisodes];
    if (this.eyeTracker.activeStartMs !== null && this.eyeTracker.activeStartMs < effectiveCursorMs) {
      const endMs = Math.min(this.eyeTracker.activeLastEndMs ?? effectiveCursorMs, effectiveCursorMs);
      allEyeEpisodes.push({
        id: `EYE-ACTIVE`,
        startMs: this.eyeTracker.activeStartMs,
        endMs,
        durationSec: Math.max(0.25, round1((endMs - this.eyeTracker.activeStartMs) / 1000)),
        incomplete: true,
      });
    }
    const eyeEpisodesInRange = allEyeEpisodes
      .filter((ep) => ep.endMs > displayStartMs && ep.startMs < effectiveCursorMs)
      .map((ep) => {
        const clippedStart = ep.startMs < displayStartMs;
        const clippedEnd = ep.endMs > effectiveCursorMs;
        const sMs = Math.max(ep.startMs, displayStartMs);
        const eMs = Math.min(ep.endMs, effectiveCursorMs);
        return {
          ...ep,
          startMs: sMs,
          endMs: eMs,
          durationSec: Math.max(0.25, round1((eMs - sMs) / 1000)),
          incomplete: ep.incomplete || clippedStart || clippedEnd,
        };
      });

    // Clinical events strictly at or before effectiveCursorMs
    const clinicalEventsInRange = this.clinicalEvents.filter(
      (ev) => ev.secIndex >= displayStartSec && ev.timeMs <= effectiveCursorMs,
    );

    // Sparkline (up to 30 evenly-spaced honest points; null on missing intervals)
    const sparklineFacial = this.buildHonestSparkline(displayStartSec, cursorSecExclusive, 24);

    // Determine overview state & status detail
    const nowRef = opts?.nowMs ?? this.latestTimeMs;
    const lastValidAgeMs =
      this.lastValidInputTimeMs !== null ? Math.max(0, nowRef - this.lastValidInputTimeMs) : null;

    const overviewState = this.deriveOverviewState(facialComp, rollComp, eyesComp);
    const lightingDisclosure = this.deriveLightingDisclosure(nowRef);
    const statusDetail = this.deriveStatusDetail(
      overviewState,
      facialComp,
      rollComp,
      eyesComp,
      lightingDisclosure,
    );

    const summarySentences = this.generateDeterministicSummary({
      facial: facialComp,
      roll: rollComp,
      eyes: eyesComp,
      gestures: gesturesInRange,
      bins: chartBins,
      rangeMinutes,
      displayStartSec,
      cursorSecExclusive,
      overviewState,
    });

    return {
      sessionKey: this.sessionKey,
      seatId: this.seatId,
      generationId: this.generationId,
      sourceKind: this.sourceKind,
      sourceLabel: info.label,
      isPlayback: info.isPlayback,
      isSynthetic: info.isSynthetic,
      timeDomain: info.timeDomain,
      lifecycle: this.lifecycle,
      overviewState,
      sessionStartMs: this.sessionStartMs,
      sessionStartWallMs: this.sessionStartWallMs,
      cursorMs: effectiveCursorMs,
      cursorSecIndex: cursorSecExclusive,
      latestObservedMs: this.latestTimeMs,
      latestObservedWallMs: this.latestWallMs,
      lastValidAgeMs,
      observedValidSeconds,
      earliestRetainedSecIndex: this.earliestSecIndex,
      isViewingHistory,
      lightingDisclosure,
      bins: chartBins,
      gesturesInRange,
      eyeEpisodesInRange,
      clinicalEventsInRange,
      scenarioTransitions: [...this.scenarioTransitions],
      comparisons: {
        facial: facialComp,
        roll: rollComp,
        eyes: eyesComp,
      },
      summarySentences,
      sparklineFacial,
      statusDetail,
      retainedBinCount: this.bins.size,
    };
  }

  private evaluateMetricAt(
    metric: OracleMetricKey,
    cursorSecExclusive: number,
  ): OracleMetricComparison {
    const meta =
      metric === "facial"
        ? { label: "Facial expression", unit: "pts", minDelta: this.cfg.sustainedFacialMinDeltaPts }
        : metric === "roll"
          ? { label: "Head roll", unit: "°", minDelta: this.cfg.sustainedRollMinDeltaDeg }
          : { label: "Eyes closed", unit: "s", minDelta: 0 };

    // Reference is ONLY visible once its endSecIndex <= cursorSecExclusive (strictly zero look-ahead!)
    const storedRef = this.references[metric];
    const ref = storedRef && storedRef.endSecIndex <= cursorSecExclusive ? storedRef : null;

    if (!ref) {
      const observedSoFar = this.countValidSecondsInRange(
        metric,
        Math.max(this.earliestSecIndex, this.referenceEligibleFromSecIndex),
        cursorSecExclusive,
      );
      return {
        metric,
        label: meta.label,
        unit: meta.unit,
        status: "building_reference",
        reference: null,
        latestWindow: null,
        delta: null,
        deltaUnit: meta.unit,
        usedProportionComparison: false,
        sustainedDirection: "insufficient",
        threeMinuteMedians: null,
        reasonText: `Building reference (${observedSoFar}/${this.cfg.minValidSecondsPerWindow} valid s needed in first 60 s).`,
      };
    }

    const latestStartSec = cursorSecExclusive - this.cfg.windowSeconds;
    if (latestStartSec < ref.endSecIndex) {
      const secAfterRef = Math.max(0, cursorSecExclusive - ref.endSecIndex);
      return {
        metric,
        label: meta.label,
        unit: meta.unit,
        status: "collecting_comparison",
        reference: ref,
        latestWindow: null,
        delta: null,
        deltaUnit: meta.unit,
        usedProportionComparison: false,
        sustainedDirection: "insufficient",
        threeMinuteMedians: null,
        reasonText: `Collecting comparison window after reference (${secAfterRef}/${this.cfg.windowSeconds} s elapsed).`,
      };
    }

    const latestStat = this.computeWindowStat(metric, latestStartSec, cursorSecExclusive);
    if (latestStat.expired) {
      return {
        metric,
        label: meta.label,
        unit: meta.unit,
        status: "unavailable_expired",
        reference: ref,
        latestWindow: null,
        delta: null,
        deltaUnit: meta.unit,
        usedProportionComparison: false,
        sustainedDirection: "insufficient",
        threeMinuteMedians: null,
        reasonText: "Comparison unavailable because earlier seconds in this window rolled out of the 10-minute ring.",
      };
    }

    const latestWindow = {
      startSecIndex: latestStartSec,
      endSecIndex: cursorSecExclusive,
      startMs: this.sessionStartMs + latestStartSec * 1000,
      endMs: this.sessionStartMs + cursorSecExclusive * 1000,
      validSeconds: latestStat.validSeconds,
      windowSeconds: this.cfg.windowSeconds,
      value: latestStat.value,
      proportion: latestStat.proportion,
      lightingUnknown: latestStat.lightingUnknown,
    };

    if (latestStat.value === null || latestStat.validSeconds < this.cfg.minValidSecondsPerWindow) {
      return {
        metric,
        label: meta.label,
        unit: meta.unit,
        status: "insufficient_evidence",
        reference: ref,
        latestWindow,
        delta: null,
        deltaUnit: meta.unit,
        usedProportionComparison: false,
        sustainedDirection: "insufficient",
        threeMinuteMedians: null,
        reasonText: `Insufficient evidence · ${latestStat.validSeconds}/${this.cfg.windowSeconds} s observed (minimum ${this.cfg.minValidSecondsPerWindow} s required).`,
      };
    }

    // Compute delta (equal denominators -> direct unit difference; unequal eye denominators -> percentage points)
    let delta: number;
    let deltaUnit = meta.unit;
    let usedProportionComparison = false;

    if (metric === "eyes" && latestStat.validSeconds !== ref.validSeconds) {
      usedProportionComparison = true;
      deltaUnit = "pp";
      const refProp = ref.proportion ?? ref.value / Math.max(1, ref.validSeconds);
      const latProp = latestStat.proportion ?? latestStat.value / Math.max(1, latestStat.validSeconds);
      delta = round1((latProp - refProp) * 100);
    } else {
      delta = round1(latestStat.value - ref.value);
    }

    // Evaluate 3-minute sustained directional trend for facial & roll
    let sustainedDirection: OracleSustainedDirection = "steady_or_mixed";
    let threeMinuteMedians: [number, number, number] | null = null;

    if (metric === "facial" || metric === "roll") {
      const w3Start = cursorSecExclusive - this.cfg.windowSeconds;
      const w2Start = w3Start - this.cfg.windowSeconds;
      const w1Start = w2Start - this.cfg.windowSeconds;
      if (w1Start >= this.referenceEligibleFromSecIndex) {
        const s1 = this.computeWindowStat(metric, w1Start, w2Start);
        const s2 = this.computeWindowStat(metric, w2Start, w3Start);
        const s3 = latestStat;
        if (
          !s1.expired &&
          !s2.expired &&
          s1.value !== null &&
          s2.value !== null &&
          s3.value !== null &&
          s1.validSeconds >= this.cfg.minValidSecondsPerWindow &&
          s2.validSeconds >= this.cfg.minValidSecondsPerWindow &&
          s3.validSeconds >= this.cfg.minValidSecondsPerWindow
        ) {
          threeMinuteMedians = [s1.value, s2.value, s3.value];
          const totalDelta = round1(s3.value - s1.value);
          if (s1.value < s2.value && s2.value < s3.value && totalDelta >= meta.minDelta) {
            sustainedDirection = "rising_3m";
          } else if (s1.value > s2.value && s2.value > s3.value && -totalDelta >= meta.minDelta) {
            sustainedDirection = "falling_3m";
          }
        } else {
          sustainedDirection = "insufficient";
        }
      } else {
        sustainedDirection = "insufficient";
      }
    }

    const reasonText = usedProportionComparison
      ? `Observed ${ref.value.toFixed(1)} s / ${ref.validSeconds} s in reference vs ${latestStat.value.toFixed(1)} s / ${latestStat.validSeconds} s in latest minute (${delta >= 0 ? "+" : ""}${delta.toFixed(1)} pp).`
      : `Compared ${ref.validSeconds}/${this.cfg.windowSeconds} s reference with ${latestStat.validSeconds}/${this.cfg.windowSeconds} s latest minute.`;

    return {
      metric,
      label: meta.label,
      unit: meta.unit,
      status: "ready",
      reference: ref,
      latestWindow,
      delta,
      deltaUnit,
      usedProportionComparison,
      sustainedDirection,
      threeMinuteMedians,
      reasonText,
    };
  }

  private countValidSecondsInRange(
    metric: OracleMetricKey,
    startSec: number,
    endSec: number,
  ): number {
    let count = 0;
    for (let s = startSec; s < endSec; s++) {
      const b = this.bins.get(s);
      if (!b) continue;
      if (metric === "facial" && b.facialComplete) count += 1;
      else if (metric === "roll" && b.rollComplete) count += 1;
      else if (metric === "eyes" && b.eyesComplete) count += 1;
    }
    return count;
  }

  private buildHonestSparkline(
    startSec: number,
    endSec: number,
    slots: number,
  ): (number | null)[] {
    const span = endSec - startSec;
    if (span <= 0) return [];
    const out: (number | null)[] = [];
    const step = Math.max(1, span / slots);
    const count = Math.min(slots, span);
    for (let i = 0; i < count; i++) {
      const s0 = Math.floor(startSec + i * step);
      const s1 = Math.max(s0 + 1, Math.floor(startSec + (i + 1) * step));
      const vals: number[] = [];
      for (let s = s0; s < s1 && s < endSec; s++) {
        const b = this.bins.get(s);
        if (b?.facialComplete && b.facialMedian !== null) vals.push(b.facialMedian);
      }
      out.push(vals.length > 0 ? round1(medianOf(vals)) : null);
    }
    return out;
  }

  private deriveOverviewState(
    facial: OracleMetricComparison,
    roll: OracleMetricComparison,
    eyes: OracleMetricComparison,
  ): OracleSeatOverviewState {
    if (this.sourceKind === "unassigned" || this.sourceKind === "synthetic_fallback") {
      return "unassigned";
    }
    if (this.sourceKind === "remote_telemetry") return "telemetry_only";
    if (this.sourceKind === "simulation") return "simulation_only";
    if (this.lifecycle === "paused" || this.lifecycle === "suspended_hidden") return "paused";
    if (this.lifecycle === "interrupted") return "signal_interrupted";
    if (facial.status === "ready" || roll.status === "ready" || eyes.status === "ready") {
      return "comparison_available";
    }
    if (
      facial.status === "insufficient_evidence" ||
      roll.status === "insufficient_evidence" ||
      eyes.status === "insufficient_evidence"
    ) {
      return "signal_interrupted";
    }
    return "collecting";
  }

  private deriveLightingDisclosure(nowMs: number): "normal" | "low_light_active" | "unknown" {
    if (this.lastFreshLumTimeMs === null || this.lastFreshLumPct === null) return "unknown";
    if (nowMs - this.lastFreshLumTimeMs > this.cfg.luminanceFreshnessMs) return "unknown";
    return this.lastFreshLumPct < this.cfg.lowLightPctThreshold ? "low_light_active" : "normal";
  }

  private deriveStatusDetail(
    state: OracleSeatOverviewState,
    facial: OracleMetricComparison,
    roll: OracleMetricComparison,
    eyes: OracleMetricComparison,
    lighting: "normal" | "low_light_active" | "unknown",
  ): string {
    if (this.sourceKind === "remote_telemetry") {
      return "Telemetry only · Trend unavailable (remote snapshots do not prove continuous local frame validity).";
    }
    if (this.sourceKind === "simulation") {
      return "Ward simulation active · Only observed scenario transitions are recorded here (no fabricated continuous trend).";
    }
    if (this.sourceKind === "synthetic_fallback") {
      return "Wireframe fallback rendered during camera unavailability — no optical evidence collected.";
    }
    if (state === "unassigned") {
      return "No camera or video feed is currently bound to this seat.";
    }
    if (state === "paused") {
      return this.lifecycle === "suspended_hidden"
        ? "Observation paused while browser tab was hidden."
        : "Operator paused playback — earlier verified observations remain visible.";
    }
    if (facial.status === "insufficient_evidence") {
      return facial.reasonText;
    }
    if (state === "signal_interrupted") {
      return "Camera observation interrupted (> 2 s without usable landmarks). Earlier verified history remains visible.";
    }
    if (state === "collecting") {
      return facial.reasonText;
    }
    if (lighting === "low_light_active") {
      return "Low-light interval (< 30%) active — affected intervals excluded from minute statistics.";
    }
    if (lighting === "unknown" && !this.sourceKind.startsWith("synthetic")) {
      return "Comparison available (ambient lighting quality not freshly measured on this feed).";
    }
    return `Comparison available across ${Math.min(facial.latestWindow?.validSeconds ?? 0, roll.latestWindow?.validSeconds ?? 0, eyes.latestWindow?.validSeconds ?? 0)}/60 valid seconds in latest minute.`;
  }

  private generateDeterministicSummary(params: {
    facial: OracleMetricComparison;
    roll: OracleMetricComparison;
    eyes: OracleMetricComparison;
    gestures: OracleGestureEpisode[];
    bins: OracleSecondBin[];
    rangeMinutes: OracleRangeMinutes;
    displayStartSec: number;
    cursorSecExclusive: number;
    overviewState: OracleSeatOverviewState;
  }): OracleEvidenceLink[] {
    const { facial, roll, eyes, gestures, bins, rangeMinutes, displayStartSec, cursorSecExclusive } = params;
    const links: OracleEvidenceLink[] = [];

    if (
      this.sourceKind === "unassigned" ||
      this.sourceKind === "remote_telemetry" ||
      this.sourceKind === "simulation" ||
      this.sourceKind === "synthetic_fallback"
    ) {
      return links;
    }

    const fmtPeriod = (s0: number, s1: number) =>
      `${formatTimeHM(this.sessionStartWallMs + s0 * 1000)}–${formatTimeHM(this.sessionStartWallMs + s1 * 1000)}`;

    // 1. Insufficient evidence in latest minute (e.g. tracking gap!)
    if (facial.status === "insufficient_evidence" && facial.latestWindow) {
      links.push({
        id: "sum-gap",
        kind: "tracking_gap",
        sentence: `Latest minute comparison is unavailable because only ${facial.latestWindow.validSeconds} of ${facial.latestWindow.windowSeconds} seconds had valid observations (minimum ${this.cfg.minValidSecondsPerWindow} s required).`,
        metricLabel: "Signal coverage",
        periodLabel: fmtPeriod(facial.latestWindow.startSecIndex, facial.latestWindow.endSecIndex),
        coverageLabel: `${facial.latestWindow.validSeconds}/${facial.latestWindow.windowSeconds} s valid`,
        calculationNote: "A 60-second comparison requires at least 45 complete 1-second bins (all four 250 ms quarters valid).",
        focusStartSec: facial.latestWindow.startSecIndex,
        focusEndSec: facial.latestWindow.endSecIndex,
      });
    } else if (facial.status === "ready" && facial.reference && facial.latestWindow && facial.latestWindow.value !== null && facial.delta !== null) {
      const refVal = Math.round(facial.reference.value);
      const latVal = Math.round(facial.latestWindow.value);
      let sentence: string;
      if (facial.delta > 0) {
        sentence = `The facial expression index rose from ${refVal} to ${latVal} points.`;
      } else if (facial.delta < 0) {
        sentence = `The facial expression index fell from ${refVal} to ${latVal} points.`;
      } else {
        sentence = `The facial expression index stayed steady at ${latVal} points.`;
      }
      links.push({
        id: "sum-facial",
        kind: "facial_comparison",
        sentence,
        metricLabel: "Facial expression index (pts)",
        periodLabel: `${fmtPeriod(facial.reference.startSecIndex, facial.reference.endSecIndex)} vs ${fmtPeriod(facial.latestWindow.startSecIndex, facial.latestWindow.endSecIndex)}`,
        coverageLabel: `Ref ${facial.reference.validSeconds}/60 s · Latest ${facial.latestWindow.validSeconds}/60 s`,
        calculationNote:
          facial.sustainedDirection === "rising_3m"
            ? `Median of complete 1-second values (${facial.delta >= 0 ? "+" : ""}${facial.delta} pts). Rising across three adjacent minutes (${facial.threeMinuteMedians?.join(" → ")} pts).`
            : facial.sustainedDirection === "falling_3m"
              ? `Median of complete 1-second values (${facial.delta} pts). Falling across three adjacent minutes (${facial.threeMinuteMedians?.join(" → ")} pts).`
              : `Median of complete 1-second values (${facial.delta >= 0 ? "+" : ""}${facial.delta} pts).`,
        focusStartSec: facial.latestWindow.startSecIndex,
        focusEndSec: facial.latestWindow.endSecIndex,
      });
    }

    // 2. Head roll sentence (when ready)
    if (roll.status === "ready" && roll.reference && roll.latestWindow && roll.latestWindow.value !== null && roll.delta !== null) {
      const refVal = Math.round(roll.reference.value);
      const latVal = Math.round(roll.latestWindow.value);
      let sentence: string;
      if (roll.delta > 0) {
        sentence = `Median head roll rose from ${refVal}° to ${latVal}°.`;
      } else if (roll.delta < 0) {
        sentence = `Median head roll fell from ${refVal}° to ${latVal}°.`;
      } else {
        sentence = `Median head roll remained steady at ${latVal}°.`;
      }
      links.push({
        id: "sum-roll",
        kind: "roll_comparison",
        sentence,
        metricLabel: "Lateral head roll (°)",
        periodLabel: `${fmtPeriod(roll.reference.startSecIndex, roll.reference.endSecIndex)} vs ${fmtPeriod(roll.latestWindow.startSecIndex, roll.latestWindow.endSecIndex)}`,
        coverageLabel: `Ref ${roll.reference.validSeconds}/60 s · Latest ${roll.latestWindow.validSeconds}/60 s`,
        calculationNote: `Absolute lateral roll median (${roll.delta >= 0 ? "+" : ""}${roll.delta}°). Lateral roll alone does not measure forward lean.`,
        focusStartSec: roll.latestWindow.startSecIndex,
        focusEndSec: roll.latestWindow.endSecIndex,
      });
    }

    // 3. Gesture episodes OR Phone-guard context sentence
    const displayedMinutes = Math.max(1, Math.min(rangeMinutes, Math.ceil((cursorSecExclusive - displayStartSec) / 60)));
    const minuteWord = displayedMinutes === 10 ? "ten minutes" : `${displayedMinutes} min`;
    const phoneGuardSeconds = bins.filter((b) => b.phoneGuardActive).length;

    if (gestures.length > 0) {
      const allZones = new Set<OracleGestureZone>();
      for (const g of gestures) for (const z of g.zones) allZones.add(z);
      const zonePhrase =
        allZones.size === 1 && allZones.has("CHEST")
          ? "hand-to-chest"
          : allZones.size === 1 && allZones.has("HEAD")
            ? "hand-to-head"
            : allZones.size === 2
              ? "hand-to-chest/head"
              : "upper-body";
      const countWord =
        gestures.length === 1
          ? "One"
          : gestures.length === 2
            ? "Two separate"
            : gestures.length === 3
              ? "Three separate"
              : `${gestures.length} separate`;
      const plural = gestures.length === 1 ? "gesture was" : "gestures were";
      links.push({
        id: "sum-gestures",
        kind: "gestures",
        sentence: `${countWord} ${zonePhrase} ${plural} flagged in the displayed ${minuteWord}.`,
        metricLabel: "Gesture episodes",
        periodLabel: fmtPeriod(displayStartSec, cursorSecExclusive),
        coverageLabel: `${gestures.length} confirmed episode${gestures.length === 1 ? "" : "s"}`,
        calculationNote: "Confirmed after ≥ 2 consecutive valid 250 ms intervals; rearms after 4 consecutive observed negative intervals. Correlated with facial index.",
        episodeIds: gestures.map((g) => g.id),
      });
    } else if (phoneGuardSeconds >= 5) {
      // Count distinct phone-guard blocks in displayed range
      let blocks = 0;
      let inBlock = false;
      for (const b of bins) {
        if (b.phoneGuardActive && !inBlock) {
          blocks += 1;
          inBlock = true;
        } else if (!b.phoneGuardActive) {
          inBlock = false;
        }
      }
      links.push({
        id: "sum-phone",
        kind: "phone_guard",
        sentence: `${blocks} downward-posture period${blocks === 1 ? "" : "s"} (${phoneGuardSeconds} s total) occurred with the phone-use guard active and no repeated gesture flags.`,
        metricLabel: "Phone-lookdown guard",
        periodLabel: fmtPeriod(displayStartSec, cursorSecExclusive),
        coverageLabel: `${phoneGuardSeconds} s guard-active · 0 gesture episodes`,
        calculationNote: "Reflects the existing isPhoneLookdownSafe guard flag; does not identify a phone object or establish patient safety.",
        focusStartSec: displayStartSec,
        focusEndSec: cursorSecExclusive,
      });
    } else if (eyes.status === "ready" && eyes.reference && eyes.latestWindow && eyes.latestWindow.value !== null && eyes.delta !== null && links.length < 3) {
      links.push({
        id: "sum-eyes",
        kind: "eyes_comparison",
        sentence: eyes.usedProportionComparison
          ? `Observed eye closure changed by ${eyes.delta >= 0 ? "+" : ""}${eyes.delta.toFixed(1)} pp (${eyes.reference.value.toFixed(1)} s / ${eyes.reference.validSeconds} s to ${eyes.latestWindow.value.toFixed(1)} s / ${eyes.latestWindow.validSeconds} s).`
          : `Observed eye closure changed from ${eyes.reference.value.toFixed(1)} s to ${eyes.latestWindow.value.toFixed(1)} s across equal ${eyes.latestWindow.validSeconds} s coverage.`,
        metricLabel: "Observed eye closure",
        periodLabel: `${fmtPeriod(eyes.reference.startSecIndex, eyes.reference.endSecIndex)} vs ${fmtPeriod(eyes.latestWindow.startSecIndex, eyes.latestWindow.endSecIndex)}`,
        coverageLabel: `Ref ${eyes.reference.validSeconds}/60 s · Latest ${eyes.latestWindow.validSeconds}/60 s`,
        calculationNote: "Estimated from valid closed 250 ms quarters × 0.25 s within complete 1-second bins.",
        focusStartSec: eyes.latestWindow.startSecIndex,
        focusEndSec: eyes.latestWindow.endSecIndex,
      });
    }

    return links;
  }
}
