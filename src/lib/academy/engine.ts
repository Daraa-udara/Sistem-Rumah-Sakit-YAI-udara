import { ACADEMY_CONFIG } from "./config";
import {
  ACADEMY_DISPATCH_START,
  computeAcademyNurseRoute,
  sampleAcademyRoutePose,
} from "./routes";
import type {
  AcademyAttemptComparison,
  AcademyCaseRuntimeState,
  AcademyCoachingPoint,
  AcademyCompletedAttempt,
  AcademyEvaluatedState,
  AcademyLogEntry,
  AcademyNurseInterval,
  AcademyNurseRuntimeState,
  AcademyObjectiveLedgerItem,
  AcademyScenarioSpec,
  AcademyScoreReport,
  AcademyTraineeInput,
} from "./types";

export function formatExerciseClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatSecPrecise(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return "—";
  const sec = ms / 1000;
  if (Math.abs(sec - Math.round(sec)) < 0.005) return `${Math.round(sec)} s`;
  return `${(Math.round(sec * 10) / 10).toFixed(1)} s`;
}

/** Computes the merged union of closed-open [start, end) intervals clipped to [clipStart, clipEnd]. */
function unionClippedIntervals(
  intervals: { start: number; end: number }[],
  clipStart: number,
  clipEnd: number,
): { start: number; end: number }[] {
  if (clipEnd <= clipStart) return [];
  const clipped = intervals
    .map((iv) => ({
      start: Math.max(clipStart, iv.start),
      end: Math.min(clipEnd, iv.end),
    }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: { start: number; end: number }[] = [];
  for (const iv of clipped) {
    const last = merged[merged.length - 1];
    if (!last || iv.start > last.end) {
      merged.push({ ...iv });
    } else {
      last.end = Math.max(last.end, iv.end);
    }
  }
  return merged;
}

/** Computes intersection of N lists of merged intervals (where ALL nurses are simultaneously busy). */
function intersectIntervalSets(
  sets: { start: number; end: number }[][],
): { start: number; end: number }[] {
  if (sets.length === 0) return [];
  let acc = sets[0];
  for (let i = 1; i < sets.length; i++) {
    const next: { start: number; end: number }[] = [];
    const cur = sets[i];
    for (const a of acc) {
      for (const b of cur) {
        const s = Math.max(a.start, b.start);
        const e = Math.min(a.end, b.end);
        if (e > s) next.push({ start: s, end: e });
      }
    }
    acc = next;
    if (acc.length === 0) break;
  }
  return acc;
}

function sumIntervalMs(intervals: { start: number; end: number }[]): number {
  return intervals.reduce((acc, iv) => acc + Math.max(0, iv.end - iv.start), 0);
}

/**
 * Pure deterministic discrete-event evaluator for WatchGuard Academy.
 *
 * Given the exact same `scenario`, `inputs`, and `atTimeMs`:
 * - Reconstructs identical case states, nurse positions, intervals, and event log every time.
 * - Enforces strict timestamp ordering at every shared millisecond `t`:
 *     1. Nurse arrivals / return-starts / releases completing at `t`
 *     2. Scheduled scenario cues with `onsetMs === t` (stable caseId order)
 *     3. Trainee inputs at `t` (stable input `seq` order)
 * - Strictly excludes unseen future cues (`onsetMs > atTimeMs`) and future inputs (`atMs > atTimeMs`).
 */
export function evaluateAcademyAttempt(
  scenario: AcademyScenarioSpec,
  rawInputs: readonly AcademyTraineeInput[],
  atTimeMs: number,
): AcademyEvaluatedState {
  const targetMs = Math.max(0, Math.min(scenario.durationMs, Math.floor(atTimeMs)));

  // Initialize runtime cases
  const cases: Record<string, AcademyCaseRuntimeState> = {};
  for (const spec of scenario.cases) {
    cases[spec.caseId] = {
      spec,
      visible: false,
      inspectedAtMs: null,
      fulfilledAtMs: null,
      fulfilledByAction: null,
      assignedNurseIndex: null,
      assignedAtMs: null,
      arrivalAtMs: null,
      nurseFreeAtMs: null,
      extraAssignmentNurseIndex: null,
      extraAssignmentAtMs: null,
    };
  }

  // Mutable nurse tracker during replay
  interface NurseTracker {
    nurseIndex: number;
    activeInterval: AcademyNurseInterval | null;
  }
  const nurseTrackers: NurseTracker[] = Array.from({ length: scenario.nurseCount }, (_, idx) => ({
    nurseIndex: idx + 1,
    activeInterval: null,
  }));

  const nurseIntervals: AcademyNurseInterval[] = [];
  const log: AcademyLogEntry[] = [];
  const acceptedInputs: AcademyTraineeInput[] = [];
  const rejectedInputs: AcademyEvaluatedState["rejectedInputs"] = [];
  const seenInputIds = new Set<string>();
  let logSeq = 1;
  let extraAssignmentsCount = 0;

  // Deduplicate & order candidate inputs up to targetMs
  const candidateInputs = [...rawInputs]
    .filter((inp) => inp.atMs <= targetMs)
    .sort((a, b) => a.atMs - b.atMs || a.seq - b.seq);

  // Build ordered timeline of interesting timestamps up to targetMs
  const timeSet = new Set<number>();
  for (const c of scenario.cases) {
    if (c.onsetMs <= targetMs) timeSet.add(c.onsetMs);
  }
  for (const inp of candidateInputs) {
    if (inp.atMs >= 0 && inp.atMs <= targetMs) timeSet.add(inp.atMs);
  }
  if (targetMs === scenario.durationMs) timeSet.add(scenario.durationMs);

  const scheduleTime = (t: number) => {
    if (t <= targetMs) timeSet.add(t);
  };

  const nextTimeAfter = (prev: number): number | null => {
    let best: number | null = null;
    for (const t of timeSet) {
      if (t > prev && (best === null || t < best)) best = t;
    }
    return best;
  };

  let curT: number | null = timeSet.has(0) ? 0 : nextTimeAfter(-1);

  while (curT !== null && curT <= targetMs) {
    const t = curT;

    // ------------------------------------------------------------------
    // 1. Nurse milestones completing AT t (arrivals, return starts, releases FIRST!)
    // ------------------------------------------------------------------
    for (const nt of nurseTrackers) {
      const iv = nt.activeInterval;
      if (!iv) continue;
      if (iv.arrivalMs === t) {
        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "nurse_arrived",
          caseId: iv.caseId,
          seatId: iv.seatId,
          nurseIndex: nt.nurseIndex,
          label: `N${nt.nurseIndex} arrived at ${iv.seatId}`,
          detail: `Modeled walk (${iv.travelMs / 1000} s) complete; starting ${iv.taskDurationMs / 1000} s exercise task.`,
        });
      }
      if (iv.returnStartMs === t) {
        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "nurse_returning",
          caseId: iv.caseId,
          seatId: iv.seatId,
          nurseIndex: nt.nurseIndex,
          label: `N${nt.nurseIndex} returning from ${iv.seatId}`,
          detail: `Exercise task complete; returning to frontdesk (${iv.travelMs / 1000} s walk).`,
        });
      }
      if (iv.freeMs === t) {
        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "nurse_free",
          caseId: iv.caseId,
          seatId: iv.seatId,
          nurseIndex: nt.nurseIndex,
          label: `N${nt.nurseIndex} available`,
          detail: `N${nt.nurseIndex} returned from ${iv.seatId} and is free to assign.`,
        });
        nt.activeInterval = null;
      }
    }

    // ------------------------------------------------------------------
    // 2. Scheduled cues arriving AT t (stable caseId order)
    // ------------------------------------------------------------------
    const arrivingCues = scenario.cases
      .filter((c) => c.onsetMs === t)
      .sort((a, b) => a.caseId.localeCompare(b.caseId));

    for (const spec of arrivingCues) {
      const st = cases[spec.caseId];
      if (!st.visible) {
        st.visible = true;
        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "cue_appeared",
          caseId: spec.caseId,
          seatId: spec.seatId,
          label: `${spec.seatId} · ${spec.title}`,
          detail: spec.cueSummary,
        });
      }
    }

    // ------------------------------------------------------------------
    // 3. Trainee inputs AT t (strictly in input sequence order)
    // ------------------------------------------------------------------
    const inputsAtT = candidateInputs.filter((inp) => inp.atMs === t);
    for (const inp of inputsAtT) {
      if (seenInputIds.has(inp.inputId)) {
        rejectedInputs.push({ input: inp, code: "duplicate", reason: "Duplicate input ignored." });
        continue;
      }
      seenInputIds.add(inp.inputId);

      // Actions accepted strictly in [0, durationMs)
      if (t < 0 || t >= scenario.durationMs) {
        rejectedInputs.push({
          input: inp,
          code: "out_of_window",
          reason: "Shift has already ended; no further actions accepted.",
        });
        continue;
      }

      const caseState = cases[inp.caseId];
      if (!caseState || !caseState.visible || caseState.spec.seatId !== inp.seatId) {
        rejectedInputs.push({
          input: inp,
          code: "case_inactive",
          reason: "Case is not active at this timestamp.",
        });
        continue;
      }

      // Handle Inspect (always allowed on visible case; never spends nurse or completes objective)
      if (inp.action === "inspect") {
        if (caseState.inspectedAtMs === null) {
          caseState.inspectedAtMs = t;
        }
        acceptedInputs.push(inp);
        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "trainee_action",
          caseId: inp.caseId,
          seatId: inp.seatId,
          action: "inspect",
          inputSeq: inp.seq,
          label: `Inspected ${inp.seatId}`,
          detail: `Reviewed visible exercise cues for ${inp.seatId}.`,
        });
        continue;
      }

      // Handle Non-Nurse Actions (record_review, log_check, acknowledge_request, record_signal_gap)
      if (inp.action !== "assign_nurse") {
        if (caseState.spec.expectedAction !== inp.action) {
          rejectedInputs.push({
            input: inp,
            code: "invalid_action",
            reason: `Action "${inp.action}" does not apply to ${inp.seatId}.`,
          });
          continue;
        }
        if (caseState.fulfilledAtMs !== null) {
          rejectedInputs.push({
            input: inp,
            code: "already_fulfilled",
            reason: `${inp.seatId} objective is already completed.`,
          });
          continue;
        }
        caseState.fulfilledAtMs = t;
        caseState.fulfilledByAction = inp.action;
        if (caseState.inspectedAtMs === null) caseState.inspectedAtMs = t;
        acceptedInputs.push(inp);

        const labelMap: Record<Exclude<typeof inp.action, "inspect" | "assign_nurse">, string> = {
          record_review: `Recorded review on ${inp.seatId}`,
          log_check: `Logged simulated check on ${inp.seatId}`,
          acknowledge_request: `Acknowledged training request on ${inp.seatId}`,
          record_signal_gap: `Recorded signal gap on ${inp.seatId}`,
        };

        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "trainee_action",
          caseId: inp.caseId,
          seatId: inp.seatId,
          action: inp.action,
          inputSeq: inp.seq,
          label: labelMap[inp.action],
          detail: `Completed ${inp.seatId} (${caseState.spec.title}) at ${formatExerciseClock(t)}.`,
        });
        continue;
      }

      // Handle Nurse Assignment (`assign_nurse`)
      const nIdx = inp.nurseIndex;
      const tracker = nurseTrackers.find((nt) => nt.nurseIndex === nIdx);
      if (!tracker) {
        rejectedInputs.push({
          input: inp,
          code: "invalid_action",
          reason: "Select a valid virtual nurse (N1 or N2).",
        });
        continue;
      }

      const isPrimaryNurseCase = caseState.spec.expectedAction === "assign_nurse";
      const isOptionalExtraCase = Boolean(caseState.spec.allowOptionalExtraAssign);

      if (!isPrimaryNurseCase && !isOptionalExtraCase) {
        rejectedInputs.push({
          input: inp,
          code: "invalid_action",
          reason: `${inp.seatId} does not accept a nurse assignment.`,
        });
        continue;
      }

      if (isPrimaryNurseCase && caseState.assignedAtMs !== null) {
        rejectedInputs.push({
          input: inp,
          code: "already_fulfilled",
          reason: `N${caseState.assignedNurseIndex} is already assigned to ${inp.seatId}.`,
        });
        continue;
      }

      if (isOptionalExtraCase && caseState.extraAssignmentAtMs !== null) {
        rejectedInputs.push({
          input: inp,
          code: "already_fulfilled",
          reason: `An optional extra check is already assigned on ${inp.seatId}.`,
        });
        continue;
      }

      // Check nurse availability (NEVER preempt or auto-queue!)
      if (tracker.activeInterval !== null) {
        const remSec = Math.ceil((tracker.activeInterval.freeMs - t) / 1000);
        const reason = `N${tracker.nurseIndex} is busy on ${tracker.activeInterval.seatId} until ${formatExerciseClock(tracker.activeInterval.freeMs)} (${remSec} s remaining). No booking made.`;
        rejectedInputs.push({
          input: inp,
          code: "nurse_busy",
          reason,
        });
        log.push({
          seq: logSeq++,
          atMs: t,
          kind: "action_rejected",
          caseId: inp.caseId,
          seatId: inp.seatId,
          nurseIndex: tracker.nurseIndex,
          action: "assign_nurse",
          inputSeq: inp.seq,
          label: `N${tracker.nurseIndex} unavailable for ${inp.seatId}`,
          detail: reason,
        });
        continue;
      }

      // Commit nurse assignment with exact modeled route travel + task duration + return
      const route = computeAcademyNurseRoute(inp.seatId);
      const taskMs =
        caseState.spec.taskDurationMs ??
        (isOptionalExtraCase
          ? ACADEMY_CONFIG.taskDurationMs.review_only_extra
          : caseState.spec.kind === "code_blue"
            ? ACADEMY_CONFIG.taskDurationMs.code_blue
            : ACADEMY_CONFIG.taskDurationMs.discomfort);

      const arrivalMs = t + route.oneWayTravelMs;
      const returnStartMs = arrivalMs + taskMs;
      const freeMs = returnStartMs + route.oneWayTravelMs;

      const interval: AcademyNurseInterval = {
        nurseIndex: tracker.nurseIndex,
        caseId: inp.caseId,
        seatId: inp.seatId,
        cueKind: caseState.spec.kind,
        isExtraAssignment: isOptionalExtraCase,
        assignedMs: t,
        arrivalMs,
        returnStartMs,
        freeMs,
        travelMs: route.oneWayTravelMs,
        taskDurationMs: taskMs,
      };

      tracker.activeInterval = interval;
      nurseIntervals.push(interval);
      scheduleTime(arrivalMs);
      scheduleTime(returnStartMs);
      scheduleTime(freeMs);
      acceptedInputs.push(inp);

      if (isPrimaryNurseCase) {
        caseState.fulfilledAtMs = t;
        caseState.fulfilledByAction = "assign_nurse";
        caseState.assignedNurseIndex = tracker.nurseIndex;
        caseState.assignedAtMs = t;
        caseState.arrivalAtMs = arrivalMs;
        caseState.nurseFreeAtMs = freeMs;
      } else {
        extraAssignmentsCount += 1;
        caseState.extraAssignmentNurseIndex = tracker.nurseIndex;
        caseState.extraAssignmentAtMs = t;
      }

      log.push({
        seq: logSeq++,
        atMs: t,
        kind: "trainee_action",
        caseId: inp.caseId,
        seatId: inp.seatId,
        nurseIndex: tracker.nurseIndex,
        action: "assign_nurse",
        inputSeq: inp.seq,
        isExtraAssignment: isOptionalExtraCase,
        label: isOptionalExtraCase
          ? `Assigned N${tracker.nurseIndex} to ${inp.seatId} (extra check)`
          : `Assigned N${tracker.nurseIndex} to ${inp.seatId}`,
        detail: `Outbound ${route.oneWayTravelSec} s (arrive ${formatExerciseClock(arrivalMs)}), task ${taskMs / 1000} s, free at ${formatExerciseClock(freeMs)}.`,
      });
    }

    if (t === scenario.durationMs) {
      log.push({
        seq: logSeq++,
        atMs: t,
        kind: "shift_ended",
        label: "Practice shift complete",
        detail: `Final state frozen at ${formatExerciseClock(t)}.`,
      });
    }

    curT = nextTimeAfter(t);
  }

  // Compute exact interpolated 2D/3D positions for each virtual nurse at `targetMs`
  const nurses: AcademyNurseRuntimeState[] = nurseTrackers.map((nt, idx) => {
    const activeIv = nurseIntervals.find(
      (iv) => iv.nurseIndex === nt.nurseIndex && targetMs >= iv.assignedMs && targetMs < iv.freeMs,
    );
    if (!activeIv) {
      return {
        nurseIndex: nt.nurseIndex,
        label: `N${nt.nurseIndex}`,
        status: "free",
        caseId: null,
        seatId: null,
        assignedMs: null,
        arrivalMs: null,
        returnStartMs: null,
        freeMs: null,
        x: ACADEMY_DISPATCH_START[0] - idx * 0.55,
        z: ACADEMY_DISPATCH_START[2] - 0.12,
        facingRad: 0,
      };
    }

    const route = computeAcademyNurseRoute(activeIv.seatId);
    if (targetMs < activeIv.arrivalMs) {
      const u =
        activeIv.arrivalMs > activeIv.assignedMs
          ? (targetMs - activeIv.assignedMs) / (activeIv.arrivalMs - activeIv.assignedMs)
          : 1;
      const pose = sampleAcademyRoutePose(route.points, u, false);
      return {
        nurseIndex: nt.nurseIndex,
        label: `N${nt.nurseIndex}`,
        status: "outbound",
        caseId: activeIv.caseId,
        seatId: activeIv.seatId,
        assignedMs: activeIv.assignedMs,
        arrivalMs: activeIv.arrivalMs,
        returnStartMs: activeIv.returnStartMs,
        freeMs: activeIv.freeMs,
        ...pose,
      };
    }

    if (targetMs < activeIv.returnStartMs) {
      const stop = route.points[route.points.length - 1];
      return {
        nurseIndex: nt.nurseIndex,
        label: `N${nt.nurseIndex}`,
        status: "at_seat",
        caseId: activeIv.caseId,
        seatId: activeIv.seatId,
        assignedMs: activeIv.assignedMs,
        arrivalMs: activeIv.arrivalMs,
        returnStartMs: activeIv.returnStartMs,
        freeMs: activeIv.freeMs,
        x: stop[0],
        z: stop[2],
        facingRad: route.seatFacingRad,
      };
    }

    const u =
      activeIv.freeMs > activeIv.returnStartMs
        ? (targetMs - activeIv.returnStartMs) / (activeIv.freeMs - activeIv.returnStartMs)
        : 1;
    const pose = sampleAcademyRoutePose(route.points, u, true);
    return {
      nurseIndex: nt.nurseIndex,
      label: `N${nt.nurseIndex}`,
      status: "returning",
      caseId: activeIv.caseId,
      seatId: activeIv.seatId,
      assignedMs: activeIv.assignedMs,
      arrivalMs: activeIv.arrivalMs,
      returnStartMs: activeIv.returnStartMs,
      freeMs: activeIv.freeMs,
      ...pose,
    };
  });

  return {
    atMs: targetMs,
    cases,
    nurses,
    nurseIntervals,
    log,
    acceptedInputs,
    rejectedInputs,
    extraAssignmentsCount,
  };
}

/**
 * Pure scoring & evidence-based coaching function.
 * Zero dependency on UI state, selected seat, or live ward settings.
 */
export function scoreAcademyAttempt(
  scenario: AcademyScenarioSpec,
  evaluated: AcademyEvaluatedState,
  opts?: { isIncomplete?: boolean },
): AcademyScoreReport {
  const isIncomplete = Boolean(opts?.isIncomplete);
  const windowEndMs = isIncomplete ? evaluated.atMs : scenario.durationMs;

  // Build per-nurse merged busy intervals clipped to [0, windowEndMs]
  const busyByNurse: { start: number; end: number }[][] = [];
  let totalNurseBusyMs = 0;
  for (let nIdx = 1; nIdx <= scenario.nurseCount; nIdx++) {
    const raw = evaluated.nurseIntervals
      .filter((iv) => iv.nurseIndex === nIdx)
      .map((iv) => ({ start: iv.assignedMs, end: iv.freeMs }));
    const merged = unionClippedIntervals(raw, 0, windowEndMs);
    busyByNurse.push(merged);
    totalNurseBusyMs += sumIntervalMs(merged);
  }
  const availableNurseMs = Math.max(1, scenario.nurseCount * windowEndMs);
  const utilizationPct = Math.round((totalNurseBusyMs / availableNurseMs) * 1000) / 10;

  // Score only cases that actually appeared by `windowEndMs` (unseen future cues excluded if abandoned!)
  const visibleSpecs = isIncomplete
    ? scenario.cases.filter((c) => c.onsetMs <= windowEndMs)
    : scenario.cases;

  let rawEarnedPoints = 0;
  let maxPossiblePoints = 0;
  const ledger: AcademyObjectiveLedgerItem[] = [];
  const cbAssignTimes: number[] = [];
  let codeBlueTotal = 0;
  let codeBlueAssigned = 0;
  let codeBlueMissed = 0;
  let codeBlueWithin10s = 0;
  let codeBlueLate = 0;

  for (const spec of visibleSpecs) {
    const st = evaluated.cases[spec.caseId];
    maxPossiblePoints += spec.basePoints + spec.speedBonusPoints;
    const bonusWindow = spec.speedBonusWindowMs ?? ACADEMY_CONFIG.speedBonusWindowMs;

    const fulfilledAtMs = st?.fulfilledAtMs ?? null;
    const timeToActionMs = fulfilledAtMs !== null ? fulfilledAtMs - spec.onsetMs : null;
    const modeledArrivalMs = st?.arrivalAtMs ?? null;
    const cueToArrivalMs = modeledArrivalMs !== null ? modeledArrivalMs - spec.onsetMs : null;

    // Resource wait breakdown over [onsetMs, fulfilledAtMs ?? windowEndMs]
    const waitEnd = fulfilledAtMs ?? windowEndMs;
    const perNurseInWait = busyByNurse.map((list) =>
      unionClippedIntervals(list, spec.onsetMs, waitEnd),
    );
    const zeroAvailIntervals = intersectIntervalSets(perNurseInWait);
    const zeroFreeNurseWaitMs = sumIntervalMs(zeroAvailIntervals);
    const totalWaitMs = Math.max(0, waitEnd - spec.onsetMs);
    const freeNurseWaitMs = Math.max(0, totalWaitMs - zeroFreeNurseWaitMs);

    let baseEarned = 0;
    let bonusEarned = 0;
    let status: AcademyObjectiveLedgerItem["status"] = isIncomplete ? "pending" : "missed";

    if (fulfilledAtMs !== null && timeToActionMs !== null) {
      baseEarned = spec.basePoints;
      if (spec.speedBonusPoints > 0) {
        if (timeToActionMs <= bonusWindow) {
          bonusEarned = spec.speedBonusPoints;
          status = "on_time";
        } else {
          status = "late";
        }
      } else {
        status = "on_time";
      }
    }

    rawEarnedPoints += baseEarned + bonusEarned;

    if (spec.kind === "code_blue") {
      codeBlueTotal += 1;
      if (fulfilledAtMs !== null && timeToActionMs !== null) {
        codeBlueAssigned += 1;
        cbAssignTimes.push(timeToActionMs);
        if (timeToActionMs <= bonusWindow) codeBlueWithin10s += 1;
        else codeBlueLate += 1;
      } else if (!isIncomplete) {
        codeBlueMissed += 1;
      }
    }

    ledger.push({
      caseId: spec.caseId,
      seatId: spec.seatId,
      kind: spec.kind,
      label: `${spec.seatId} · ${spec.title}`,
      onsetMs: spec.onsetMs,
      fulfilledAtMs,
      timeToActionMs,
      modeledArrivalMs,
      cueToArrivalMs,
      zeroFreeNurseWaitMs,
      freeNurseWaitMs,
      baseEarned,
      baseMax: spec.basePoints,
      bonusEarned,
      bonusMax: spec.speedBonusPoints,
      status,
    });
  }

  const penaltyPoints = Math.min(
    ACADEMY_CONFIG.extraAssignmentPenaltyCap,
    evaluated.extraAssignmentsCount * ACADEMY_CONFIG.extraAssignmentPenalty,
  );
  const totalScore = Math.max(0, Math.min(100, rawEarnedPoints - penaltyPoints));

  const meanCodeBlueAssignMs =
    cbAssignTimes.length > 0
      ? Math.round(cbAssignTimes.reduce((a, b) => a + b, 0) / cbAssignTimes.length)
      : null;

  // Build deterministic evidence-based coaching points ("Why did A4 wait?", missed cues, extra assignments)
  const coachingPoints: AcademyCoachingPoint[] = [];

  for (const item of ledger) {
    if (item.kind === "code_blue" && item.zeroFreeNurseWaitMs > 0) {
      // Find which nurses were busy at onsetMs
      const busyAtOnset = evaluated.nurseIntervals
        .filter((iv) => iv.assignedMs <= item.onsetMs && iv.freeMs > item.onsetMs)
        .sort((a, b) => a.assignedMs - b.assignedMs);
      const extraCause = busyAtOnset.find((iv) => iv.isExtraAssignment);
      const causeIv = extraCause ?? busyAtOnset[busyAtOnset.length - 1];
      const firstFreeMs = busyAtOnset.length > 0 ? Math.min(...busyAtOnset.map((iv) => iv.freeMs)) : item.onsetMs;
      const firstFreeNurse = busyAtOnset.find((iv) => iv.freeMs === firstFreeMs);

      const causeInput = causeIv
        ? evaluated.acceptedInputs.find(
            (inp) =>
              inp.action === "assign_nurse" &&
              inp.caseId === causeIv.caseId &&
              inp.atMs === causeIv.assignedMs,
          )
        : undefined;

      const steps: AcademyCoachingPoint["evidenceSteps"] = [];
      if (causeIv) {
        steps.push({
          atMs: causeIv.assignedMs,
          inputSeq: causeInput?.seq,
          text: causeIv.isExtraAssignment
            ? `You sent N${causeIv.nurseIndex} to ${causeIv.seatId}. The exercise showed a review-only cue at ${causeIv.seatId} with no assignment requested.`
            : `N${causeIv.nurseIndex} was assigned to ${causeIv.seatId} until ${formatExerciseClock(causeIv.freeMs)}.`,
        });
      }
      steps.push({
        atMs: item.onsetMs,
        text: `${item.seatId} entered Code Blue. ${busyAtOnset
          .map((iv) => `N${iv.nurseIndex} was assigned to ${iv.seatId}`)
          .join(". ")}.`,
      });
      if (firstFreeNurse) {
        const delayAfterFreeSec =
          item.fulfilledAtMs !== null
            ? Math.round((item.fulfilledAtMs - firstFreeMs) / 1000)
            : null;
        steps.push({
          atMs: firstFreeMs,
          text:
            delayAfterFreeSec !== null
              ? `N${firstFreeNurse.nurseIndex} became available. You assigned N${firstFreeNurse.nurseIndex} to ${item.seatId} ${delayAfterFreeSec} s later.`
              : `N${firstFreeNurse.nurseIndex} became available at ${formatExerciseClock(firstFreeMs)}.`,
        });
      }

      const retryFromMs = causeIv ? causeIv.assignedMs : item.onsetMs;
      coachingPoints.push({
        id: `why-${item.caseId}`,
        title: `Why did ${item.seatId} wait?`,
        whatHappened: `${item.seatId} waited ${formatSecPrecise(item.zeroFreeNurseWaitMs)} with 0/2 nurses available before assignment (${formatSecPrecise(item.timeToActionMs)} total time to assign).`,
        evidenceSteps: steps,
        practiceSuggestion: extraCause
          ? `Retry from ${formatExerciseClock(retryFromMs)} and keep N${extraCause.nurseIndex} free instead of assigning an extra check to ${extraCause.seatId}.`
          : `Retry from ${formatExerciseClock(retryFromMs)} to practice nurse timing before ${item.seatId}'s Code Blue.`,
        focusAtMs: item.onsetMs,
        retryFromMs,
        retryBeforeInputSeq: causeInput?.seq,
        replayWindowStartMs: Math.max(0, retryFromMs),
        replayWindowEndMs: Math.min(scenario.durationMs, item.fulfilledAtMs ?? firstFreeMs),
      });
    } else if (item.status === "missed") {
      coachingPoints.push({
        id: `missed-${item.caseId}`,
        title: `Missed cue on ${item.seatId}`,
        whatHappened: `${item.label} appeared at ${formatExerciseClock(item.onsetMs)} and remained unanswered until shift end.`,
        evidenceSteps: [
          {
            atMs: item.onsetMs,
            text: `${item.label} appeared at ${formatExerciseClock(item.onsetMs)} (${item.baseMax + item.bonusMax} pts available).`,
          },
        ],
        practiceSuggestion: `Retry from ${formatExerciseClock(item.onsetMs)} to handle ${item.seatId} as soon as its cue appears.`,
        focusAtMs: item.onsetMs,
        retryFromMs: item.onsetMs,
        replayWindowStartMs: Math.max(0, item.onsetMs - 2_000),
        replayWindowEndMs: Math.min(scenario.durationMs, item.onsetMs + 12_000),
      });
    }
  }

  // Standalone extra assignment coaching if not already covered by a Code Blue wait
  if (evaluated.extraAssignmentsCount > 0 && !coachingPoints.some((cp) => cp.id.startsWith("why-"))) {
    const extraIv = evaluated.nurseIntervals.find((iv) => iv.isExtraAssignment);
    if (extraIv) {
      const causeInput = evaluated.acceptedInputs.find(
        (inp) => inp.caseId === extraIv.caseId && inp.action === "assign_nurse",
      );
      coachingPoints.push({
        id: `extra-${extraIv.caseId}`,
        title: `Extra assignment on ${extraIv.seatId}`,
        whatHappened: `Assigning N${extraIv.nurseIndex} to review-only seat ${extraIv.seatId} deducted ${ACADEMY_CONFIG.extraAssignmentPenalty} points and committed N${extraIv.nurseIndex} for ${(extraIv.freeMs - extraIv.assignedMs) / 1000} s.`,
        evidenceSteps: [
          {
            atMs: extraIv.assignedMs,
            inputSeq: causeInput?.seq,
            text: `You sent N${extraIv.nurseIndex} to ${extraIv.seatId} (review-only cue).`,
          },
        ],
        practiceSuggestion: `Retry from ${formatExerciseClock(extraIv.assignedMs)} and record a review without assigning a nurse.`,
        focusAtMs: extraIv.assignedMs,
        retryFromMs: extraIv.assignedMs,
        retryBeforeInputSeq: causeInput?.seq,
        replayWindowStartMs: Math.max(0, extraIv.assignedMs - 2_000),
        replayWindowEndMs: Math.min(scenario.durationMs, extraIv.freeMs),
      });
    }
  }

  return {
    isIncomplete,
    elapsedMs: windowEndMs,
    rawEarnedPoints,
    penaltyPoints,
    totalScore,
    maxPossiblePoints,
    extraAssignmentsCount: evaluated.extraAssignmentsCount,
    codeBlueTotal,
    codeBlueAssigned,
    codeBlueMissed,
    codeBlueWithin10s,
    codeBlueLate,
    meanCodeBlueAssignMs,
    totalNurseBusyMs,
    availableNurseMs,
    utilizationPct,
    ledger,
    coachingPoints,
  };
}

/**
 * Slices accepted inputs immediately BEFORE a branch point (`cutTimeMs`, optionally before `cutInputSeq`),
 * keeping all prior commitments (including active nurse trips) and discarding ALL future trainee inputs!
 */
export function branchInputsBefore(
  originalInputs: readonly AcademyTraineeInput[],
  cutTimeMs: number,
  cutInputSeq?: number,
): AcademyTraineeInput[] {
  return originalInputs
    .filter((inp) => {
      if (inp.atMs < cutTimeMs) return true;
      if (inp.atMs === cutTimeMs && cutInputSeq !== undefined && inp.seq < cutInputSeq) return true;
      return false;
    })
    .map((inp) => ({ ...inp }));
}

/** Compares two completed attempts ONLY when schedule, version, staffing, and duration match identically. */
export function compareAcademyAttempts(
  base: AcademyCompletedAttempt,
  candidate: AcademyCompletedAttempt,
): AcademyAttemptComparison {
  const compatible =
    base.scenario.templateId === candidate.scenario.templateId &&
    base.scenario.version === candidate.scenario.version &&
    base.scenario.seed === candidate.scenario.seed &&
    base.scenario.durationMs === candidate.scenario.durationMs &&
    base.scenario.nurseCount === candidate.scenario.nurseCount;

  if (!compatible) {
    return {
      compatible: false,
      incompatibilityReason: "Only attempts using the identical scenario, seed, duration, and staffing can be compared.",
      scoreDelta: 0,
      extraAssignmentsDelta: 0,
      codeBlueWithin10sDelta: 0,
      meanCodeBlueAssignDeltaMs: null,
      totalBusyDeltaMs: 0,
      utilizationDeltaPct: 0,
      perCase: [],
    };
  }

  const perCase = base.score.ledger.map((bItem) => {
    const cItem = candidate.score.ledger.find((x) => x.caseId === bItem.caseId);
    const bPts = bItem.baseEarned + bItem.bonusEarned;
    const cPts = cItem ? cItem.baseEarned + cItem.bonusEarned : 0;
    const assignDeltaMs =
      bItem.timeToActionMs !== null && cItem && cItem.timeToActionMs !== null
        ? cItem.timeToActionMs - bItem.timeToActionMs
        : null;
    return {
      caseId: bItem.caseId,
      seatId: bItem.seatId,
      kind: bItem.kind,
      baseAssignMs: bItem.timeToActionMs,
      retryAssignMs: cItem?.timeToActionMs ?? null,
      assignDeltaMs,
      basePoints: bPts,
      retryPoints: cPts,
      pointsDelta: cPts - bPts,
    };
  });

  const meanDelta =
    base.score.meanCodeBlueAssignMs !== null && candidate.score.meanCodeBlueAssignMs !== null
      ? candidate.score.meanCodeBlueAssignMs - base.score.meanCodeBlueAssignMs
      : null;

  return {
    compatible: true,
    scoreDelta: candidate.score.totalScore - base.score.totalScore,
    extraAssignmentsDelta:
      candidate.score.extraAssignmentsCount - base.score.extraAssignmentsCount,
    codeBlueWithin10sDelta:
      candidate.score.codeBlueWithin10s - base.score.codeBlueWithin10s,
    meanCodeBlueAssignDeltaMs: meanDelta,
    totalBusyDeltaMs: candidate.score.totalNurseBusyMs - base.score.totalNurseBusyMs,
    utilizationDeltaPct:
      Math.round((candidate.score.utilizationPct - base.score.utilizationPct) * 10) / 10,
    perCase,
  };
}
