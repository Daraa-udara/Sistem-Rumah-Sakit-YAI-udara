import { EMERGENCY_CONFIG } from "./config";
import type {
  EmergencyClockBasis,
  EmergencyEpisode,
  EmergencyMetricSnapshot,
  EmergencyMilestone,
  EmergencyOtherAlertSeat,
  EmergencyReconcileInput,
  EmergencyReducerState,
} from "./types";

const FALLBACK_NURSE_NAMES = new Set(["Rapid Response Nurse", "Triage Nurse", "Nurse"]);

export function createInitialEmergencyState(sessionGeneration = 1): EmergencyReducerState {
  return {
    sessionGeneration,
    nextEpisodeSeq: 1,
    viewMode: "normal",
    focusedEpisodeToken: null,
    episodes: [],
    recentClosed: [],
    otherAlerts: [],
    lastAnnouncement: null,
    expansionDeferred: false,
  };
}

function sourceDescriptor(
  sourceNode: EmergencyReconcileInput["seats"][number]["sourceNode"],
  wardSource: EmergencyReconcileInput["source"],
): { label: string; verified: boolean } {
  if (sourceNode === "LIVE_CAM" || wardSource === "webcam") {
    return { label: "Live camera", verified: true };
  }
  if (sourceNode === "DEMO_CCTV" || wardSource === "demo") {
    return { label: "Demo CCTV playback", verified: true };
  }
  if (sourceNode === "MOBILE_NODE") {
    return { label: "Remote mobile node", verified: false };
  }
  if (wardSource === "scene3d") {
    return { label: "3D ward simulation", verified: true };
  }
  if (wardSource === "sim") {
    return { label: "2D ward simulation", verified: true };
  }
  return { label: "Source unverified", verified: false };
}

function captureMetrics(
  seat: EmergencyReconcileInput["seats"][number],
  wallMs: number,
  isBaseline: boolean,
): EmergencyMetricSnapshot {
  const m = seat.metrics;
  const validEar = Number.isFinite(m.ear) && m.ear > 0;
  const validTilt = Number.isFinite(m.headTiltDeg) && m.headTiltDeg > 0;
  const validPain = Number.isFinite(m.painScore);
  const validEyes = Number.isFinite(m.eyesClosedSec);
  return {
    ear: validEar ? Number(m.ear.toFixed(2)) : null,
    headTiltDeg: validTilt ? Number(m.headTiltDeg.toFixed(1)) : null,
    painScore: validPain ? Math.round(m.painScore) : null,
    eyesClosedSec: validEyes ? Number(m.eyesClosedSec.toFixed(1)) : null,
    capturedAtWallMs: isBaseline ? null : wallMs,
    staleOrUnavailable: !validEar && !validTilt,
  };
}

/**
 * Formats elapsed milliseconds as `MM:SS` or `MM:SS.t` (tenths ONLY when supported).
 * Always tabular-ready and strictly non-negative.
 */
export function formatElapsedClock(ms: number | null, showTenths = true): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "—";
  const clamped = Math.max(0, ms);
  const totalTenths = Math.floor(clamped / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  const base = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  return showTenths ? `${base}.${tenths}` : base;
}

/**
 * Computes the three distinct timers for an episode from immutable anchors:
 * 1. `alertAgeMs` (total alert age while active, or frozen at dispatch)
 * 2. `timeToDispatchMs` (frozen alert-to-dispatch interval once dispatched)
 * 3. `timeSinceDispatchMs` (elapsed since confirmed dispatch)
 *
 * Strictly recomputes from anchors (never increments per render; never extrapolates through paused sim!).
 */
export function computeEpisodeTimers(
  ep: EmergencyEpisode,
  nowMonoMs: number,
  currentSimClockMs: number,
  simRunning: boolean,
): {
  alertAgeMs: number | null;
  timeToDispatchMs: number | null;
  timeSinceDispatchMs: number | null;
  supportsTenths: boolean;
  clockLabel: string;
} {
  if (ep.clockBasis === "restored_unknown") {
    return {
      alertAgeMs: null,
      timeToDispatchMs: ep.alertToDispatchMs,
      timeSinceDispatchMs:
        ep.dispatchedAtMonotonicMs !== null ? Math.max(0, nowMonoMs - ep.dispatchedAtMonotonicMs) : null,
      supportsTenths: false,
      clockLabel: "Start time unknown",
    };
  }

  if (ep.clockBasis === "sim_clock") {
    const simNow = simRunning ? currentSimClockMs : (ep.lastKnownSimClockMs ?? currentSimClockMs);
    const alertAgeMs =
      ep.onsetSimClockMs !== null
        ? ep.alertToDispatchMs !== null
          ? ep.alertToDispatchMs
          : Math.max(0, simNow - ep.onsetSimClockMs)
        : null;
    const timeSinceDispatchMs =
      ep.dispatchedAtSimClockMs !== null ? Math.max(0, simNow - ep.dispatchedAtSimClockMs) : null;
    return {
      alertAgeMs,
      timeToDispatchMs: ep.alertToDispatchMs,
      timeSinceDispatchMs,
      supportsTenths: true,
      clockLabel: "Sim time",
    };
  }

  if (ep.clockBasis === "demo_clock") {
    // Demo clock passes demoTimeMs into `nowMonoMs`
    const alertAgeMs =
      ep.onsetMonotonicMs !== null
        ? ep.alertToDispatchMs !== null
          ? ep.alertToDispatchMs
          : Math.max(0, nowMonoMs - ep.onsetMonotonicMs)
        : null;
    const timeSinceDispatchMs =
      ep.dispatchedAtMonotonicMs !== null ? Math.max(0, nowMonoMs - ep.dispatchedAtMonotonicMs) : null;
    return {
      alertAgeMs,
      timeToDispatchMs: ep.alertToDispatchMs,
      timeSinceDispatchMs,
      supportsTenths: true,
      clockLabel: "Demo clock",
    };
  }

  // Live monotonic or observed_here
  const alertAgeMs =
    ep.onsetMonotonicMs !== null
      ? ep.alertToDispatchMs !== null
        ? ep.alertToDispatchMs
        : Math.max(0, nowMonoMs - ep.onsetMonotonicMs)
      : null;
  const timeSinceDispatchMs =
    ep.dispatchedAtMonotonicMs !== null ? Math.max(0, nowMonoMs - ep.dispatchedAtMonotonicMs) : null;
  return {
    alertAgeMs,
    timeToDispatchMs: ep.alertToDispatchMs,
    timeSinceDispatchMs,
    supportsTenths: true,
    clockLabel: ep.clockBasis === "observed_here" ? "Observed here for" : "Elapsed",
  };
}

/**
 * Deterministic ordering for incident chips:
 * 1. Undispatched critical seats first (earliest known onset, then seat ID)
 * 2. Dispatched follow-ups second (most recently dispatched first, then seat ID)
 * 3. Ceased / completed episodes last
 */
export function sortEmergencyEpisodes(episodes: readonly EmergencyEpisode[]): EmergencyEpisode[] {
  const rank = (p: EmergencyEpisode["phase"]) =>
    p === "critical_active" ? 0 : p === "dispatched" ? 1 : p === "ceased_unverified" ? 2 : 3;

  return [...episodes].sort((a, b) => {
    const rDiff = rank(a.phase) - rank(b.phase);
    if (rDiff !== 0) return rDiff;
    const aOnset = a.onsetMonotonicMs ?? a.onsetSimClockMs ?? Number.MAX_SAFE_INTEGER;
    const bOnset = b.onsetMonotonicMs ?? b.onsetSimClockMs ?? Number.MAX_SAFE_INTEGER;
    if (aOnset !== bOnset) return aOnset - bOnset;
    return a.seatId.localeCompare(b.seatId);
  });
}

function findMatchingCodeBlueEvent(
  events: EmergencyReconcileInput["events"],
  seatId: string,
  sinceWallMs: number | null,
) {
  for (const ev of events) {
    if (ev.seatId !== seatId || ev.kind !== "CODE_BLUE_FAINT") continue;
    if (sinceWallMs !== null && ev.wall < sinceWallMs - 15_000) continue;
    return ev;
  }
  return null;
}

function findMatchingDispatchEvent(
  events: EmergencyReconcileInput["events"],
  seatId: string,
  afterWallMs: number | null,
) {
  for (const ev of events) {
    if (ev.seatId !== seatId || ev.kind !== "NURSE_DISPATCHED") continue;
    if (afterWallMs !== null && ev.wall < afterWallMs - 2000) continue;
    return ev;
  }
  return null;
}

/**
 * Pure deterministic reconciliation of accepted ward state into Emergency Command episodes.
 *
 * Guarantees:
 * - Baseline load/hydration/reset NEVER auto-expands or plays a new emergency takeover.
 * - Genuinely new CRITICAL_FAINT transitions open once if no incident is being handled.
 * - Secondary CRITICAL_FAINT arrivals NEVER steal focus or retarget pending dispatch buttons.
 * - Preserves At-Alert metrics, original onset anchor, and local acknowledgement across updates & dispatch.
 */
export function reconcileWardIntoEmergency(
  prev: EmergencyReducerState,
  input: EmergencyReconcileInput,
  opts?: { deferAutoExpand?: boolean },
): EmergencyReducerState {
  const isBaseline = Boolean(input.isBaselineSync);
  let nextSeq = prev.nextEpisodeSeq;
  const knownRosterNames = new Set(input.nurses.map((n) => n.name));

  // Track other non-critical active alerts (Pain & Sleeping) separately
  const otherAlerts: EmergencyOtherAlertSeat[] = [];
  for (const s of input.seats) {
    if (s.status === "PAIN_DISTRESS" || s.status === "SLEEPING_WARNING") {
      otherAlerts.push({
        seatId: s.id,
        seatLabel: s.label,
        status: s.status,
        patientCode: s.patientCode,
        detail: s.aiTriageNote,
      });
    }
  }

  const activeBySeat = new Map<string, EmergencyEpisode>();
  const keptEpisodes: EmergencyEpisode[] = [];
  const nextClosed = [...prev.recentClosed];

  for (const ep of prev.episodes) {
    if (ep.phase !== "retired") {
      activeBySeat.set(ep.seatId, ep);
    }
  }

  const newlyCreatedCritical: EmergencyEpisode[] = [];

  for (const seat of input.seats) {
    const existing = activeBySeat.get(seat.id);
    const src = sourceDescriptor(seat.sourceNode, input.source);

    // ------------------------------------------------------------------
    // CASE A: Seat is currently CRITICAL_FAINT
    // ------------------------------------------------------------------
    if (seat.status === "CRITICAL_FAINT") {
      if (existing && existing.phase === "critical_active") {
        // Reconcile the SAME active critical episode (preserve timer, At-Alert metrics, local ack!)
        const lateEvent =
          !existing.triggerEventId
            ? findMatchingCodeBlueEvent(input.events, seat.id, existing.onsetWallMs)
            : null;
        keptEpisodes.push({
          ...existing,
          currentWardStatus: seat.status,
          patientCode: seat.patientCode || existing.patientCode,
          triggerEventId: existing.triggerEventId ?? lateEvent?.id ?? null,
          triggerDetail: existing.triggerDetail || lateEvent?.detail || seat.aiTriageNote,
          lastKnownSimClockMs: input.clock,
          latestMetrics: captureMetrics(seat, input.nowWallMs, false),
        });
        activeBySeat.delete(seat.id);
      } else {
        // Retire any previous non-critical episode on this seat (e.g. previous dispatched/ceased episode!)
        if (existing) {
          nextClosed.unshift({
            ...existing,
            phase: "retired",
            closedAtWallMs: input.nowWallMs,
          });
          activeBySeat.delete(seat.id);
        }

        // Create brand-new critical episode with immutable token
        const ev = findMatchingCodeBlueEvent(input.events, seat.id, isBaseline ? null : input.nowWallMs);
        const token = `${prev.sessionGeneration}:${seat.id}:${nextSeq++}`;

        let clockBasis: EmergencyClockBasis;
        let onsetMono: number | null = null;
        let onsetWall: number | null = null;
        let onsetSim: number | null = null;

        if (isBaseline) {
          // Restored or seeded startup alert: NEVER fabricate an onset at reload!
          if (ev && Number.isFinite(ev.wall) && ev.wall > 0 && ev.wall <= input.nowWallMs) {
            const elapsedAlready = Math.max(0, input.nowWallMs - ev.wall);
            clockBasis = "observed_here";
            onsetMono = input.nowMonoMs - elapsedAlready;
            onsetWall = ev.wall;
          } else {
            clockBasis = "restored_unknown";
          }
        } else if (input.simRunning && (input.source === "sim" || input.source === "scene3d")) {
          clockBasis = "sim_clock";
          onsetSim = input.clock;
          onsetWall = input.nowWallMs;
        } else if (seat.sourceNode === "MOBILE_NODE") {
          clockBasis = "observed_here";
          onsetMono = input.nowMonoMs;
          onsetWall = input.nowWallMs;
        } else {
          clockBasis = "live_monotonic";
          onsetMono = input.nowMonoMs;
          onsetWall = input.nowWallMs;
        }

        const metrics = captureMetrics(seat, input.nowWallMs, isBaseline);
        const initialMilestone: EmergencyMilestone = {
          id: `MS-${token}-alert`,
          kind: "alert_observed",
          label: isBaseline ? "Pre-existing alert reconciled" : "Alert observed",
          elapsedMs: clockBasis === "restored_unknown" ? null : 0,
          wallMs: onsetWall,
          timestampUnknown: clockBasis === "restored_unknown",
          detail: ev?.detail || seat.aiTriageNote,
        };

        const openCriticalTask = input.nurseTasks.find(
          (tk) => tk.seatId === seat.id && !tk.completed,
        );

        const created: EmergencyEpisode = {
          episodeToken: token,
          sessionGeneration: prev.sessionGeneration,
          seatId: seat.id,
          seatLabel: seat.label,
          zone: seat.zone,
          zoneLabel: seat.zoneLabel,
          patientCode: seat.patientCode || null,
          sourceLabel: src.label,
          sourceVerified: src.verified,
          phase: "critical_active",
          preexistingOnLoad: isBaseline,
          unread: !isBaseline,
          triggerEventId: ev?.id ?? null,
          triggerDetail: ev?.detail || seat.aiTriageNote,
          currentWardStatus: seat.status,
          clockBasis,
          onsetMonotonicMs: onsetMono,
          onsetWallMs: onsetWall,
          onsetSimClockMs: onsetSim,
          lastKnownSimClockMs: input.clock,
          atAlertMetrics: metrics,
          latestMetrics: metrics,
          acknowledgedLocally: false,
          acknowledgedAtMs: null,
          acknowledgedAtWallMs: null,
          dispatchTxState: "idle",
          dispatchError: null,
          dispatchedAtMonotonicMs: null,
          dispatchedAtSimClockMs: null,
          dispatchedAtWallMs: null,
          alertToDispatchMs: null,
          recordedStoreResponseSec: null,
          assignedNurseName: null,
          assignedNurseIsFallback: false,
          linkedTaskId: openCriticalTask?.id ?? null,
          linkedDispatchEventId: null,
          taskCompleted: false,
          taskCompletedAtWallMs: null,
          milestones: [initialMilestone],
          closedAtWallMs: null,
        };

        keptEpisodes.push(created);
        if (!isBaseline) newlyCreatedCritical.push(created);
      }
      continue;
    }

    // ------------------------------------------------------------------
    // CASE B: Seat is DISPATCHED and had a tracked episode
    // ------------------------------------------------------------------
    if (seat.status === "DISPATCHED" && existing) {
      if (existing.phase === "critical_active") {
        // Freeze alert-to-dispatch interval and capture confirmed assignment!
        const dispEv = findMatchingDispatchEvent(input.events, seat.id, existing.onsetWallMs);
        const replacementTask = input.nurseTasks.find(
          (tk) => tk.seatId === seat.id && !tk.completed,
        );
        const rawNurse = seat.dispatchedNurse;
        const isFallback =
          !rawNurse || (FALLBACK_NURSE_NAMES.has(rawNurse) && !knownRosterNames.has(rawNurse));

        let alertToDispatchMs: number | null = null;
        if (existing.clockBasis === "sim_clock" && existing.onsetSimClockMs !== null) {
          alertToDispatchMs = Math.max(0, input.clock - existing.onsetSimClockMs);
        } else if (existing.onsetMonotonicMs !== null) {
          alertToDispatchMs = Math.max(0, input.nowMonoMs - existing.onsetMonotonicMs);
        }

        const milestone: EmergencyMilestone = {
          id: `MS-${existing.episodeToken}-disp`,
          kind: "dispatch_recorded",
          label: isFallback
            ? "Dispatch recorded (roster fallback)"
            : `Dispatch recorded · ${rawNurse}`,
          elapsedMs: alertToDispatchMs,
          wallMs: dispEv?.wall ?? input.nowWallMs,
          detail: dispEv?.detail,
        };

        keptEpisodes.push({
          ...existing,
          phase: "dispatched",
          unread: false,
          currentWardStatus: seat.status,
          dispatchTxState: "recorded",
          dispatchError: null,
          dispatchedAtMonotonicMs: input.nowMonoMs,
          dispatchedAtSimClockMs: existing.clockBasis === "sim_clock" ? input.clock : null,
          dispatchedAtWallMs: dispEv?.wall ?? input.nowWallMs,
          alertToDispatchMs,
          recordedStoreResponseSec:
            dispEv?.responseSec ?? replacementTask?.responseSec ?? null,
          assignedNurseName: rawNurse,
          assignedNurseIsFallback: isFallback,
          linkedTaskId: replacementTask?.id ?? existing.linkedTaskId,
          linkedDispatchEventId: dispEv?.id ?? null,
          lastKnownSimClockMs: input.clock,
          latestMetrics: captureMetrics(seat, input.nowWallMs, false),
          milestones: [...existing.milestones, milestone],
        });
      } else {
        // Already dispatched -> watch for linked task completion
        const linkedTask = existing.linkedTaskId
          ? input.nurseTasks.find((tk) => tk.id === existing.linkedTaskId)
          : null;
        const completedNow = Boolean(linkedTask?.completed) && !existing.taskCompleted;
        const milestones = completedNow
          ? [
              ...existing.milestones,
              {
                id: `MS-${existing.episodeToken}-done`,
                kind: "task_completed" as const,
                label: "Linked task marked completed",
                elapsedMs:
                  existing.onsetMonotonicMs !== null
                    ? Math.max(0, input.nowMonoMs - existing.onsetMonotonicMs)
                    : null,
                wallMs: input.nowWallMs,
              },
            ]
          : existing.milestones;

        keptEpisodes.push({
          ...existing,
          phase: completedNow ? "task_completed" : existing.phase,
          currentWardStatus: seat.status,
          taskCompleted: existing.taskCompleted || completedNow,
          taskCompletedAtWallMs: completedNow ? input.nowWallMs : existing.taskCompletedAtWallMs,
          lastKnownSimClockMs: input.clock,
          latestMetrics: captureMetrics(seat, input.nowWallMs, false),
          milestones,
        });
      }
      activeBySeat.delete(seat.id);
      continue;
    }

    // ------------------------------------------------------------------
    // CASE C: Seat is no longer CRITICAL_FAINT or DISPATCHED (e.g. SAFE / EMPTY / PAIN / SLEEP)
    // ------------------------------------------------------------------
    if (existing) {
      if (existing.phase === "critical_active") {
        // Alert ceased without a linked dispatch! NEVER infer recovery or staff response.
        const linkedTask = existing.linkedTaskId
          ? input.nurseTasks.find((tk) => tk.id === existing.linkedTaskId)
          : null;
        const taskDone = Boolean(linkedTask?.completed);
        const milestone: EmergencyMilestone = taskDone
          ? {
              id: `MS-${existing.episodeToken}-taskdone`,
              kind: "task_completed",
              label: "Task completed (no preceding frontdesk dispatch recorded)",
              elapsedMs:
                existing.onsetMonotonicMs !== null
                  ? Math.max(0, input.nowMonoMs - existing.onsetMonotonicMs)
                  : null,
              wallMs: input.nowWallMs,
            }
          : {
              id: `MS-${existing.episodeToken}-ceased`,
              kind: "alert_ceased",
              label: "No longer flagged · No dispatch recorded",
              elapsedMs:
                existing.onsetMonotonicMs !== null
                  ? Math.max(0, input.nowMonoMs - existing.onsetMonotonicMs)
                  : null,
              wallMs: input.nowWallMs,
            };

        const updated: EmergencyEpisode = {
          ...existing,
          phase: taskDone ? "task_completed" : "ceased_unverified",
          currentWardStatus: seat.status,
          dispatchTxState: existing.dispatchTxState === "sending" ? "unconfirmed" : "idle",
          taskCompleted: taskDone,
          taskCompletedAtWallMs: taskDone ? input.nowWallMs : null,
          milestones: [...existing.milestones, milestone],
          closedAtWallMs: input.nowWallMs,
        };
        if (seat.status === "EMPTY") {
          nextClosed.unshift({ ...updated, phase: "retired" });
        } else {
          keptEpisodes.push(updated);
        }
      } else if (existing.phase === "dispatched") {
        // Dispatched seat returned to SAFE / EMPTY -> check if linked task completed
        const linkedTask = existing.linkedTaskId
          ? input.nurseTasks.find((tk) => tk.id === existing.linkedTaskId)
          : null;
        const completedNow = Boolean(linkedTask?.completed) && !existing.taskCompleted;
        const milestones = completedNow
          ? [
              ...existing.milestones,
              {
                id: `MS-${existing.episodeToken}-done`,
                kind: "task_completed" as const,
                label: "Task completed",
                elapsedMs:
                  existing.onsetMonotonicMs !== null
                    ? Math.max(0, input.nowMonoMs - existing.onsetMonotonicMs)
                    : null,
                wallMs: input.nowWallMs,
              },
            ]
          : existing.milestones;
        const updated: EmergencyEpisode = {
          ...existing,
          phase: completedNow ? "task_completed" : existing.phase,
          currentWardStatus: seat.status,
          taskCompleted: existing.taskCompleted || completedNow,
          taskCompletedAtWallMs: completedNow ? input.nowWallMs : existing.taskCompletedAtWallMs,
          milestones,
          closedAtWallMs: seat.status === "EMPTY" ? input.nowWallMs : existing.closedAtWallMs,
        };
        if (seat.status === "EMPTY") {
          nextClosed.unshift({ ...updated, phase: "retired" });
        } else {
          keptEpisodes.push(updated);
        }
      } else {
        // Already ceased/completed: keep readable until user returns to dashboard or seat clears
        if (seat.status === "EMPTY") {
          nextClosed.unshift({ ...existing, phase: "retired", closedAtWallMs: input.nowWallMs });
        } else {
          keptEpisodes.push({ ...existing, currentWardStatus: seat.status });
        }
      }
      activeBySeat.delete(seat.id);
    }
  }

  const sorted = sortEmergencyEpisodes(keptEpisodes);
  const trimmedClosed = nextClosed.slice(0, EMERGENCY_CONFIG.maxRecentClosedEpisodes);

  // Focus safety & auto-expansion logic:
  // - NEVER steal focus from a currently focused episode when a 2nd critical incident arrives!
  // - Only auto-expand on genuinely NEW critical transitions when not already in expanded/minimized handling,
  //   OR surface a deferred strip if a modal/gesture prevents safe layout expansion.
  let focusedToken = prev.focusedEpisodeToken;
  const focusedStillExists = Boolean(
    focusedToken && sorted.some((e) => e.episodeToken === focusedToken),
  );
  if (!focusedStillExists) {
    focusedToken = sorted[0]?.episodeToken ?? null;
  }

  let viewMode = prev.viewMode;
  let expansionDeferred = prev.expansionDeferred;
  let lastAnnouncement = prev.lastAnnouncement;

  if (newlyCreatedCritical.length > 0) {
    const firstNew = sortEmergencyEpisodes(newlyCreatedCritical)[0];
    lastAnnouncement = {
      id: firstNew.episodeToken,
      text:
        newlyCreatedCritical.length === 1
          ? `Code Blue reported on ${firstNew.seatLabel}.`
          : `${newlyCreatedCritical.length} seats entered Code Blue (${newlyCreatedCritical.map((e) => e.seatId).join(", ")}).`,
    };

    const hadActiveCriticalBefore = prev.episodes.some((e) => e.phase === "critical_active");

    if (!hadActiveCriticalBefore && prev.viewMode === "normal") {
      // No incident was currently being handled -> focus earliest new incident and expand once!
      focusedToken = firstNew.episodeToken;
      if (opts?.deferAutoExpand) {
        expansionDeferred = true;
      } else {
        viewMode = "expanded";
        expansionDeferred = false;
      }
    } else if (!focusedStillExists) {
      focusedToken = firstNew.episodeToken;
    }
    // IMPORTANT: If another episode IS already focused (e.g. A4 while B2 arrives),
    // focusedToken stays pinned on A4! Operator switches deliberately!
  }

  // Mark currently focused episode read
  const finalEpisodes = sorted.map((ep) =>
    ep.episodeToken === focusedToken && ep.unread ? { ...ep, unread: false } : ep,
  );

  return {
    sessionGeneration: prev.sessionGeneration,
    nextEpisodeSeq: nextSeq,
    viewMode,
    focusedEpisodeToken: focusedToken,
    episodes: finalEpisodes,
    recentClosed: trimmedClosed,
    otherAlerts,
    lastAnnouncement,
    expansionDeferred,
  };
}

/** Local-only acknowledgement (zero audio/store/audit side effects!). */
export function acknowledgeEmergencyEpisode(
  state: EmergencyReducerState,
  episodeToken: string,
  nowMonoMs: number,
  nowWallMs: number,
  currentSimClockMs?: number,
): EmergencyReducerState {
  return {
    ...state,
    episodes: state.episodes.map((ep) => {
      if (ep.episodeToken !== episodeToken || ep.acknowledgedLocally) return ep;
      const elapsedMs =
        ep.clockBasis === "sim_clock" && ep.onsetSimClockMs !== null && currentSimClockMs !== undefined
          ? Math.max(0, currentSimClockMs - ep.onsetSimClockMs)
          : ep.onsetMonotonicMs !== null
            ? Math.max(0, nowMonoMs - ep.onsetMonotonicMs)
            : null;
      return {
        ...ep,
        acknowledgedLocally: true,
        acknowledgedAtMs: nowMonoMs,
        acknowledgedAtWallMs: nowWallMs,
        milestones: [
          ...ep.milestones,
          {
            id: `MS-${ep.episodeToken}-ack`,
            kind: "acknowledged_here",
            label: "Acknowledged on this dashboard",
            elapsedMs,
            wallMs: nowWallMs,
          },
        ],
      };
    }),
  };
}

export function focusEmergencyEpisode(
  state: EmergencyReducerState,
  episodeToken: string,
): EmergencyReducerState {
  if (!state.episodes.some((e) => e.episodeToken === episodeToken)) return state;
  return {
    ...state,
    focusedEpisodeToken: episodeToken,
    episodes: state.episodes.map((e) =>
      e.episodeToken === episodeToken ? { ...e, unread: false } : e,
    ),
  };
}
