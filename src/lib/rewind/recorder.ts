import type { SeatStatus } from "@/lib/types";
import { REWIND_CONFIG, type RewindConfig } from "./config";
import type {
  RewindAlertStatus,
  RewindAvailability,
  RewindClipSample,
  RewindClockDomain,
  RewindEventMarker,
  RewindIncident,
  RewindMarkerKind,
  RewindObservationInput,
  RewindPoseFidelity,
  RewindSample,
  RewindSource,
} from "./types";

const ALERT_STATUSES = new Set<SeatStatus>([
  "CRITICAL_FAINT",
  "PAIN_DISTRESS",
  "SLEEPING_WARNING",
]);

const ALERT_SEVERITY: Record<RewindAlertStatus, number> = {
  SLEEPING_WARNING: 1,
  PAIN_DISTRESS: 2,
  CRITICAL_FAINT: 3,
};

export function isRewindAlertStatus(status: SeatStatus): status is RewindAlertStatus {
  return ALERT_STATUSES.has(status);
}

export function sourceDisplayLabel(source: RewindSource): string {
  switch (source) {
    case "SIM_MANUAL":
      return "Simulation · Manual";
    case "SIM_SURGE":
      return "Simulation · Surge";
    case "DEMO_CCTV":
      return "Demo CCTV";
    case "LIVE_CAM":
      return "Live Camera";
    case "MOBILE_NODE":
      return "Mobile Node";
    case "REMOTE_SYNC":
      return "Remote Sync";
    case "SYNTHETIC_EXAMPLE":
      return "Synthetic Example";
  }
}

export function alertDisplayLabel(status: RewindAlertStatus): string {
  switch (status) {
    case "CRITICAL_FAINT":
      return "Code Blue · Faint";
    case "PAIN_DISTRESS":
      return "Acute Pain";
    case "SLEEPING_WARNING":
      return "Sleeping Check";
  }
}

function availabilityForFidelity(fidelity: RewindPoseFidelity): RewindAvailability {
  switch (fidelity) {
    case "measured_signed":
    case "derived_unsigned":
      return "full_pose";
    case "metrics_only":
      return "metrics_only";
    case "event_only":
      return "event_only";
  }
}

function sanitizeSample(input: RewindObservationInput): RewindSample {
  const sample: RewindSample = {
    tMs: input.timeMs,
    valid: input.valid,
    status: input.status,
    postureContext: input.postureContext,
    poseFidelity: input.poseFidelity,
  };
  if (input.valid) {
    if (typeof input.ear === "number" && Number.isFinite(input.ear)) {
      sample.ear = Number(input.ear.toFixed(3));
    }
    if (typeof input.headTiltDeg === "number" && Number.isFinite(input.headTiltDeg)) {
      sample.headTiltDeg = Number(input.headTiltDeg.toFixed(1));
    }
    if (
      typeof input.signedHeadRollDeg === "number" &&
      Number.isFinite(input.signedHeadRollDeg)
    ) {
      sample.signedHeadRollDeg = Number(input.signedHeadRollDeg.toFixed(1));
    }
    if (
      typeof input.signedHeadPitchDeg === "number" &&
      Number.isFinite(input.signedHeadPitchDeg)
    ) {
      sample.signedHeadPitchDeg = Number(input.signedHeadPitchDeg.toFixed(1));
    }
    if (typeof input.eyesClosedSec === "number" && Number.isFinite(input.eyesClosedSec)) {
      sample.eyesClosedSec = Number(Math.max(0, input.eyesClosedSec).toFixed(1));
    }
    if (typeof input.painScore === "number" && Number.isFinite(input.painScore)) {
      sample.painScore = Number(Math.max(0, Math.min(100, input.painScore)).toFixed(1));
    }
    if (typeof input.chestClutchDetected === "boolean") {
      sample.chestClutchDetected = input.chestClutchDetected;
    }
    if (typeof input.phoneUseDetected === "boolean") {
      sample.phoneUseDetected = input.phoneUseDetected;
    }
  }
  return sample;
}

function toClipSample(sample: RewindSample, triggerTimeMs: number): RewindClipSample {
  const { tMs, ...rest } = sample;
  return {
    ...rest,
    relMs: Math.round(tMs - triggerTimeMs),
  };
}

function downsampleIfNeeded<T extends { relMs: number; status: SeatStatus; valid: boolean }>(
  items: T[],
  cap: number,
  pinnedRelMs: Set<number>,
): T[] {
  if (items.length <= cap) return items;
  // Always retain first, last, all status transitions, validity transitions, and pinned marker instants
  const keepIndices = new Set<number>([0, items.length - 1]);
  for (let i = 1; i < items.length; i += 1) {
    const prev = items[i - 1];
    const cur = items[i];
    if (
      cur.status !== prev.status ||
      cur.valid !== prev.valid ||
      pinnedRelMs.has(cur.relMs)
    ) {
      keepIndices.add(i - 1);
      keepIndices.add(i);
    }
  }
  if (keepIndices.size >= cap) {
    // Keep most recent transitions plus trigger
    return Array.from(keepIndices)
      .sort((a, b) => a - b)
      .slice(-cap)
      .map((idx) => items[idx]);
  }
  const remainingSlots = cap - keepIndices.size;
  const candidates: number[] = [];
  for (let i = 1; i < items.length - 1; i += 1) {
    if (!keepIndices.has(i)) candidates.push(i);
  }
  const stride = Math.max(1, Math.ceil(candidates.length / Math.max(1, remainingSlots)));
  for (let i = 0; i < candidates.length && keepIndices.size < cap; i += stride) {
    keepIndices.add(candidates[i]);
  }
  return Array.from(keepIndices)
    .sort((a, b) => a - b)
    .map((idx) => items[idx]);
}

interface SeatSegmentState {
  seatId: string;
  seatLabel: string;
  occupancySeq: number;
  occupancySessionKey: string;
  source: RewindSource | null;
  clockDomain: RewindClockDomain | null;
  lastSampleTimeMs: number | null;
  lastValid: boolean;
  lastAcceptedStatus: SeatStatus;
  /** Currently active alert episode for deduplication; cleared when seat returns to baseline. */
  activeAlertStatus: RewindAlertStatus | null;
  activeIncidentId: string | null;
  lastTriggerWallMs: number;
  lastTriggerTimeMs: number | null;
  buffer: RewindSample[];
}

export class RewindRecorder {
  private readonly cfg: RewindConfig;
  private readonly segments = new Map<string, SeatSegmentState>();
  private readonly activeRecordings = new Map<string, RewindIncident>();
  private incidents: RewindIncident[] = [];
  private readonly seenEventIds = new Set<string>();
  private idSeq = 0;

  constructor(config: Partial<RewindConfig> = {}) {
    this.cfg = { ...REWIND_CONFIG, ...config };
  }

  private getOrCreateSegment(seatId: string, seatLabel?: string): SeatSegmentState {
    let seg = this.segments.get(seatId);
    if (!seg) {
      seg = {
        seatId,
        seatLabel: seatLabel ?? `Seat ${seatId}`,
        occupancySeq: 1,
        occupancySessionKey: `occ-${seatId}-1`,
        source: null,
        clockDomain: null,
        lastSampleTimeMs: null,
        lastValid: true,
        lastAcceptedStatus: "SAFE",
        activeAlertStatus: null,
        activeIncidentId: null,
        lastTriggerWallMs: 0,
        lastTriggerTimeMs: null,
        buffer: [],
      };
      this.segments.set(seatId, seg);
    } else if (seatLabel) {
      seg.seatLabel = seatLabel;
    }
    return seg;
  }

  /**
   * Seeds initial seat statuses at startup without creating fake incidents or fabricated pre-roll.
   * Existing seeded alerts (e.g., startup A4/A3/A2) are recorded as already-active baseline states
   * so they never generate fabricated replays, while returning to SAFE and re-entering later will.
   */
  initializeFromStartup(
    seats: { id: string; label?: string; status: SeatStatus }[],
  ): void {
    for (const s of seats) {
      const seg = this.getOrCreateSegment(s.id, s.label);
      seg.lastAcceptedStatus = s.status;
      seg.activeAlertStatus = isRewindAlertStatus(s.status) ? s.status : null;
      seg.activeIncidentId = null;
      seg.buffer = [];
      seg.lastSampleTimeMs = null;
    }
  }

  /**
   * Breaks a seat's observation segment cleanly (seat clear, occupant change, source switch,
   * camera rebinding, or clock discontinuity). Never stitches across segments.
   */
  endSegment(seatId: string, reason: "clear" | "source_change" | "discontinuity" | "rebind"): void {
    const seg = this.segments.get(seatId);
    if (!seg) return;

    const collecting = this.activeRecordings.get(seatId);
    if (collecting && collecting.completionState === "collecting") {
      collecting.completionState = "segmented_early";
      this.activeRecordings.delete(seatId);
    }

    seg.buffer = [];
    seg.lastSampleTimeMs = null;
    seg.lastValid = true;
    seg.source = null;
    seg.clockDomain = null;

    if (reason === "clear") {
      seg.occupancySeq += 1;
      seg.occupancySessionKey = `occ-${seatId}-${seg.occupancySeq}`;
      seg.lastAcceptedStatus = "EMPTY";
      seg.activeAlertStatus = null;
      seg.activeIncidentId = null;
    } else if (reason === "source_change" || reason === "discontinuity" || reason === "rebind") {
      seg.occupancySeq += 1;
      seg.occupancySessionKey = `occ-${seatId}-${seg.occupancySeq}`;
      seg.activeIncidentId = null;
    }
  }

  /** Ends all active segments cleanly (e.g. ward reset or global source discontinuity). */
  endAllSegments(reason: "clear" | "source_change" | "discontinuity"): void {
    for (const seatId of this.segments.keys()) {
      this.endSegment(seatId, reason);
    }
  }

  /**
   * Records a genuinely accepted observation for a single seat.
   * Returns the newly created incident if this observation triggered a new alert episode,
   * otherwise null.
   */
  recordObservation(input: RewindObservationInput): RewindIncident | null {
    const seg = this.getOrCreateSegment(input.seatId, input.seatLabel);
    const wallMs = input.wallMs ?? Date.now();

    // Seat cleared -> break segment and drop occupancy continuity immediately
    if (input.status === "EMPTY") {
      this.endSegment(input.seatId, "clear");
      return null;
    }

    // Check continuity: source change, clock domain change, or clock discontinuity
    const sourceChanged =
      seg.source !== null &&
      seg.source !== input.source &&
      !(
        (seg.source === "SIM_MANUAL" && input.source === "SIM_SURGE") ||
        (seg.source === "SIM_SURGE" && input.source === "SIM_MANUAL")
      );
    const domainChanged = seg.clockDomain !== null && seg.clockDomain !== input.clockDomain;
    const clockDiscontinuous =
      seg.lastSampleTimeMs !== null &&
      !domainChanged &&
      (input.timeMs < seg.lastSampleTimeMs - 50 ||
        input.timeMs - seg.lastSampleTimeMs > this.cfg.discontinuityJumpMs);

    if (sourceChanged || domainChanged || clockDiscontinuous) {
      this.endSegment(
        input.seatId,
        sourceChanged ? "source_change" : "discontinuity",
      );
    }

    seg.source = input.source;
    seg.clockDomain = input.clockDomain;

    const prevStatus = seg.lastAcceptedStatus;
    const statusChanged = input.status !== prevStatus;
    const validChanged = input.valid !== seg.lastValid;

    // Rate-limit continuous steady samples to ~10 Hz while ALWAYS keeping exact transitions & marker instants
    const tooSoon =
      seg.lastSampleTimeMs !== null &&
      input.timeMs - seg.lastSampleTimeMs < this.cfg.targetSampleIntervalMs &&
      !statusChanged &&
      !validChanged &&
      !input.correlatedEventId;

    if (tooSoon) {
      return null;
    }

    const sample = sanitizeSample(input);
    const wasValid = seg.lastValid;
    seg.lastSampleTimeMs = input.timeMs;
    seg.lastValid = input.valid;
    seg.lastAcceptedStatus = input.status;

    // Append to per-seat rolling pre-roll buffer & prune strictly to preRollMs + hard point cap
    seg.buffer.push(sample);
    const minKeepTime = input.timeMs - this.cfg.preRollMs;
    while (seg.buffer.length > 1 && seg.buffer[0].tMs < minKeepTime) {
      // Keep one sample just before the boundary if within one interval so [-30s, 0] is well-bracketed
      if (seg.buffer.length > 2 && seg.buffer[1].tMs <= minKeepTime) {
        seg.buffer.shift();
      } else {
        break;
      }
    }
    if (seg.buffer.length > this.cfg.maxBufferPointsPerSeat) {
      seg.buffer.splice(0, seg.buffer.length - this.cfg.maxBufferPointsPerSeat);
    }

    // Feed active collecting post-roll clip if this seat belongs to the same segment & domain
    const collecting = this.activeRecordings.get(input.seatId);
    if (
      collecting &&
      collecting.completionState === "collecting" &&
      collecting.occupancySessionKey === seg.occupancySessionKey &&
      collecting.clockDomain === input.clockDomain
    ) {
      const relMs = Math.round(input.timeMs - collecting.triggerTimeMs);
      if (relMs >= 0 && relMs <= this.cfg.postRollMs) {
        this.appendClipSample(collecting, toClipSample(sample, collecting.triggerTimeMs));
        if (wasValid && !input.valid) {
          collecting.hasGaps = true;
          this.appendMarker(collecting, {
            id: `mk-${++this.idSeq}`,
            relMs,
            wallMs,
            kind: "TRACKING_LOST",
            label: "Tracking lost",
          });
        } else if (!wasValid && input.valid) {
          this.appendMarker(collecting, {
            id: `mk-${++this.idSeq}`,
            relMs,
            wallMs,
            kind: "TRACKING_REACQUIRED",
            label: "Tracking reacquired",
          });
        }
        if (relMs >= this.cfg.postRollMs) {
          collecting.completionState = "complete";
          this.activeRecordings.delete(input.seatId);
        }
      } else if (relMs > this.cfg.postRollMs) {
        collecting.completionState = "complete";
        this.activeRecordings.delete(input.seatId);
      }
    }

    // Return to baseline closes the active alert episode so a later re-entry starts a new incident
    if (!isRewindAlertStatus(input.status)) {
      if (input.status === "SAFE") {
        if (seg.activeAlertStatus !== null && collecting && collecting.completionState === "collecting") {
          const relMs = Math.round(input.timeMs - collecting.triggerTimeMs);
          if (relMs >= 0 && relMs <= this.cfg.postRollMs) {
            this.appendMarker(collecting, {
              id: `mk-${++this.idSeq}`,
              relMs,
              wallMs,
              kind: "RESOLVED_SAFE",
              label: "Returned to Safe",
              status: "SAFE",
            });
          }
        }
        seg.activeAlertStatus = null;
      }
      return null;
    }

    // Deduplicate: same correlated event ID already recorded
    if (input.correlatedEventId && this.seenEventIds.has(input.correlatedEventId)) {
      return null;
    }

    // Check if this is a genuine new alert entry OR a genuine escalation (e.g. SLEEPING -> CRITICAL_FAINT)
    const prevAlert = seg.activeAlertStatus;
    const isNewEntry = prevAlert === null;
    const isGenuineEscalation =
      prevAlert !== null &&
      prevAlert !== input.status &&
      ALERT_SEVERITY[input.status] > ALERT_SEVERITY[prevAlert];

    if (!isNewEntry && !isGenuineEscalation) {
      // Repeated frame or duplicate scenario click for the same alert status -> ignore!
      return null;
    }

    // Extra time-based deduplication guard for identical duplicate deliveries at same instant
    if (
      seg.lastTriggerTimeMs !== null &&
      Math.abs(input.timeMs - seg.lastTriggerTimeMs) < 50 &&
      prevAlert === input.status
    ) {
      return null;
    }

    if (input.correlatedEventId) {
      this.seenEventIds.add(input.correlatedEventId);
    }

    // If escalating while an earlier clip is still collecting, add an ESCALATION marker to the prior clip & finalize it
    let linkedIncidentId: string | undefined;
    if (isGenuineEscalation && seg.activeIncidentId) {
      linkedIncidentId = seg.activeIncidentId;
      const prior = this.incidents.find((inc) => inc.id === linkedIncidentId);
      if (prior && prior.completionState === "collecting" && prior.clockDomain === input.clockDomain) {
        const priorRelMs = Math.round(input.timeMs - prior.triggerTimeMs);
        if (priorRelMs >= 0 && priorRelMs <= this.cfg.postRollMs) {
          this.appendMarker(prior, {
            id: `mk-${++this.idSeq}`,
            relMs: priorRelMs,
            wallMs,
            kind: "ESCALATION",
            label: `Escalated to ${alertDisplayLabel(input.status)}`,
            status: input.status,
            correlatedEventId: input.correlatedEventId,
          });
        }
        prior.completionState = "complete";
      }
      this.activeRecordings.delete(input.seatId);
    }

    // Snapshot rolling pre-roll samples strictly within [-preRollMs, 0]
    const preRollStart = input.timeMs - this.cfg.preRollMs;
    const clipSamples: RewindClipSample[] = [];
    for (const s of seg.buffer) {
      if (s.tMs >= preRollStart - this.cfg.targetSampleIntervalMs && s.tMs <= input.timeMs) {
        clipSamples.push(toClipSample(s, input.timeMs));
      }
    }
    if (clipSamples.length === 0 || clipSamples[clipSamples.length - 1].relMs !== 0) {
      clipSamples.push(toClipSample(sample, input.timeMs));
    }

    const startRelMs = Math.min(0, clipSamples[0].relMs);
    const hasGaps = this.detectGapsInSamples(clipSamples);
    const incidentId = `RWD-${++this.idSeq}`;
    const episodeKey = `${input.seatId}:${seg.occupancySessionKey}:${input.status}:${Math.round(input.timeMs)}`;

    const markers: RewindEventMarker[] = [];
    // Include tracking loss/reacquisition markers if they happened inside the pre-roll
    for (let i = 1; i < clipSamples.length; i += 1) {
      if (clipSamples[i - 1].valid && !clipSamples[i].valid) {
        markers.push({
          id: `mk-${++this.idSeq}`,
          relMs: clipSamples[i].relMs,
          wallMs: wallMs + clipSamples[i].relMs,
          kind: "TRACKING_LOST",
          label: "Tracking lost",
        });
      } else if (!clipSamples[i - 1].valid && clipSamples[i].valid) {
        markers.push({
          id: `mk-${++this.idSeq}`,
          relMs: clipSamples[i].relMs,
          wallMs: wallMs + clipSamples[i].relMs,
          kind: "TRACKING_REACQUIRED",
          label: "Tracking reacquired",
        });
      }
    }

    markers.push({
      id: `mk-${++this.idSeq}`,
      relMs: 0,
      wallMs,
      kind: "ALERT_TRIGGER",
      label: `${alertDisplayLabel(input.status)} triggered`,
      status: input.status,
      correlatedEventId: input.correlatedEventId,
    });

    const incident: RewindIncident = {
      id: incidentId,
      seatId: input.seatId,
      seatLabel: seg.seatLabel,
      occupancySessionKey: seg.occupancySessionKey,
      source: input.source,
      sourceLabel: sourceDisplayLabel(input.source),
      clockDomain: input.clockDomain,
      alertStatus: input.status,
      correlatedEventId: input.correlatedEventId,
      episodeKey,
      triggerTimeMs: input.timeMs,
      triggerWallMs: wallMs,
      startRelMs,
      endRelMs: 0,
      completionState: "collecting",
      availability: availabilityForFidelity(input.poseFidelity),
      poseFidelity: input.poseFidelity,
      isSyntheticExample: false,
      isStepTransition: Boolean(input.isStepTransition),
      ruleSnapshot: input.ruleSnapshot ? { ...input.ruleSnapshot } : undefined,
      samples: clipSamples,
      markers,
      hasGaps,
      linkedIncidentId,
    };

    seg.activeAlertStatus = input.status;
    seg.activeIncidentId = incidentId;
    seg.lastTriggerWallMs = wallMs;
    seg.lastTriggerTimeMs = input.timeMs;

    // Enforce bounded active recordings
    if (this.activeRecordings.size >= this.cfg.maxActiveRecordings) {
      const oldestKey = this.activeRecordings.keys().next().value;
      if (oldestKey !== undefined) {
        const old = this.activeRecordings.get(oldestKey);
        if (old && old.completionState === "collecting") {
          old.completionState = "complete";
        }
        this.activeRecordings.delete(oldestKey);
      }
    }
    this.activeRecordings.set(input.seatId, incident);

    // Prepend newest incident and evict oldest beyond maxIncidents, releasing evicted arrays
    this.incidents = [incident, ...this.incidents];
    while (this.incidents.length > this.cfg.maxIncidents) {
      const evicted = this.incidents.pop();
      if (evicted) {
        if (this.activeRecordings.get(evicted.seatId)?.id === evicted.id) {
          this.activeRecordings.delete(evicted.seatId);
        }
        evicted.samples.length = 0;
        evicted.markers.length = 0;
      }
    }

    return incident;
  }

  /**
   * Attaches a genuinely observed intervention marker (dispatch / checked / resolved)
   * ONLY if correlated with an active or within-window incident for that seat & occupancy.
   */
  recordInterventionMarker(opts: {
    seatId: string;
    kind: Extract<RewindMarkerKind, "NURSE_DISPATCHED" | "WELLNESS_CHECKED" | "RESOLVED_SAFE">;
    label: string;
    timeMs: number;
    clockDomain: RewindClockDomain;
    wallMs?: number;
    correlatedEventId?: string;
    resultingStatus?: SeatStatus;
  }): boolean {
    const seg = this.segments.get(opts.seatId);
    if (!seg) return false;
    const wallMs = opts.wallMs ?? Date.now();

    const target =
      this.activeRecordings.get(opts.seatId) ??
      this.incidents.find(
        (inc) =>
          inc.seatId === opts.seatId &&
          inc.occupancySessionKey === seg.occupancySessionKey &&
          inc.clockDomain === opts.clockDomain,
      );

    if (
      !target ||
      target.occupancySessionKey !== seg.occupancySessionKey ||
      target.clockDomain !== opts.clockDomain
    ) {
      return false;
    }

    const relMs = Math.round(opts.timeMs - target.triggerTimeMs);
    if (relMs < 0 || relMs > this.cfg.postRollMs) {
      return false;
    }

    // Deduplicate identical marker kind at near-identical instant
    const dup = target.markers.some(
      (m) =>
        m.kind === opts.kind &&
        (Math.abs(m.relMs - relMs) < 100 ||
          (opts.correlatedEventId && m.correlatedEventId === opts.correlatedEventId)),
    );
    if (dup) return false;

    this.appendMarker(target, {
      id: `mk-${++this.idSeq}`,
      relMs,
      wallMs,
      kind: opts.kind,
      label: opts.label,
      status: opts.resultingStatus,
      correlatedEventId: opts.correlatedEventId,
    });

    // Also update endRelMs if marker extends within post-roll
    if (relMs > target.endRelMs) {
      target.endRelMs = Math.min(this.cfg.postRollMs, relMs);
    }

    // If wellness checked or resolved safe, clear activeAlertStatus so a later re-entry creates a new incident
    if (opts.kind === "WELLNESS_CHECKED" || opts.kind === "RESOLVED_SAFE") {
      seg.activeAlertStatus = null;
    }

    return true;
  }

  /**
   * Advances time on collecting clips so completed post-roll clips freeze cleanly
   * even if no new sample arrives right at +10s.
   */
  flushExpiredRecordings(clockDomain: RewindClockDomain, currentTimeMs: number): boolean {
    let changed = false;
    for (const [seatId, clip] of this.activeRecordings.entries()) {
      if (clip.clockDomain !== clockDomain) continue;
      if (currentTimeMs - clip.triggerTimeMs >= this.cfg.postRollMs) {
        clip.completionState = "complete";
        this.activeRecordings.delete(seatId);
        changed = true;
      }
    }
    return changed;
  }

  private appendClipSample(clip: RewindIncident, sample: RewindClipSample): void {
    const last = clip.samples[clip.samples.length - 1];
    if (last && sample.relMs < last.relMs) return;
    if (last && sample.relMs === last.relMs) {
      clip.samples[clip.samples.length - 1] = sample;
    } else {
      if (last && sample.relMs - last.relMs > this.cfg.staleGapThresholdMs) {
        clip.hasGaps = true;
      }
      clip.samples.push(sample);
    }
    if (!sample.valid) clip.hasGaps = true;
    clip.endRelMs = Math.max(clip.endRelMs, sample.relMs);

    if (clip.samples.length > this.cfg.maxClipPoints) {
      const pinned = new Set(clip.markers.map((m) => m.relMs));
      pinned.add(0);
      clip.samples = downsampleIfNeeded(clip.samples, this.cfg.maxClipPoints, pinned);
    }
  }

  private appendMarker(clip: RewindIncident, marker: RewindEventMarker): void {
    clip.markers = [...clip.markers, marker].sort((a, b) => a.relMs - b.relMs);
  }

  private detectGapsInSamples(samples: RewindClipSample[]): boolean {
    for (let i = 0; i < samples.length; i += 1) {
      if (!samples[i].valid) return true;
      if (i > 0 && samples[i].relMs - samples[i - 1].relMs > this.cfg.staleGapThresholdMs) {
        return true;
      }
    }
    return false;
  }

  getIncidents(): RewindIncident[] {
    return this.incidents;
  }

  getIncidentById(id: string): RewindIncident | undefined {
    return this.incidents.find((inc) => inc.id === id);
  }

  getLatestIncidentForSeat(seatId: string): RewindIncident | undefined {
    return this.incidents.find((inc) => inc.seatId === seatId);
  }

  getIncidentByEventId(eventId: string): RewindIncident | undefined {
    return this.incidents.find((inc) => inc.correlatedEventId === eventId);
  }

  getActiveRecordingCount(): number {
    return this.activeRecordings.size;
  }

  getRetainedSampleCount(): number {
    let total = 0;
    for (const seg of this.segments.values()) total += seg.buffer.length;
    for (const inc of this.incidents) total += inc.samples.length;
    return total;
  }

  clearAll(): void {
    for (const seg of this.segments.values()) {
      seg.buffer.length = 0;
      seg.lastSampleTimeMs = null;
      seg.source = null;
      seg.clockDomain = null;
      seg.activeIncidentId = null;
    }
    for (const inc of this.incidents) {
      inc.samples.length = 0;
      inc.markers.length = 0;
    }
    this.activeRecordings.clear();
    this.incidents = [];
    this.seenEventIds.clear();
  }
}
