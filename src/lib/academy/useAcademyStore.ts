"use client";

import { create } from "zustand";
import { ACADEMY_CONFIG, type AcademySeatId } from "./config";
import {
  branchInputsBefore,
  evaluateAcademyAttempt,
  scoreAcademyAttempt,
} from "./engine";
import {
  createEightSeatsTwoNursesScenario,
  createExampleRetryInputs,
  createInterruptedHandoffScenario,
  createQuietWaitingRoomScenario,
  createSampleAttemptInputs,
  createTwoCallsAtOnceScenario,
  generateSurpriseScenario,
} from "./scenarios";
import type {
  AcademyActionKind,
  AcademyCompletedAttempt,
  AcademyDifficulty,
  AcademyEvaluatedState,
  AcademyLifecyclePhase,
  AcademyMode,
  AcademyScenarioSpec,
  AcademyTraineeInput,
} from "./types";

/**
 * Isolated client-only in-memory Zustand store for Feature #07 — WatchGuard Academy.
 *
 * Strict isolation guarantees:
 * - Zero localStorage / IndexedDB persistence.
 * - Zero BroadcastChannel, Firebase, Firestore, Gemini, camera, audio, or PA writes.
 * - Never calls `useWardStore` actions (`selectSeat`, `setSource`, `resetSim`, dispatch).
 */

interface AcademyStoreState {
  isOpen: boolean;
  phase: AcademyLifecyclePhase;
  mode: AcademyMode;
  difficulty: AcademyDifficulty;
  selectedTemplateId: string;
  scenario: AcademyScenarioSpec;
  attemptId: string;
  originKind: AcademyCompletedAttempt["originKind"];
  parentAttemptId: string | null;
  branchedFromMs: number | null;

  // Exercise clock & playback
  exerciseMs: number;
  countdownRemainingSec: number;
  timeScale: number; // 0.5 or 1 in guided; 1 in challenge; 0.5/1/2/4 in replay
  pausedCount: number;
  interruptedCount: number;
  interruptedByRealWard: boolean;
  hintsUsed: number;
  hintVisible: boolean;
  viewMode: "2d" | "3d";

  // Trainee actions & evaluated snapshot
  inputs: AcademyTraineeInput[];
  nextInputSeq: number;
  evaluated: AcademyEvaluatedState;
  inspectedCaseId: string | null;
  lastFeedback: { tone: "info" | "warn" | "ok"; text: string } | null;

  // Replay & Comparison state
  activeReviewAttemptId: string | null;
  compareAttemptId: string | null;
  replayPlaying: boolean;
  replaySpeed: 0.5 | 1 | 2 | 4;
  replayCursorMs: number;
  replayWindowEndMs: number | null;

  // Session-only history (bounded to 5 + pinned parent if comparing)
  history: AcademyCompletedAttempt[];

  // Actions
  openAcademy: () => void;
  closeAcademy: () => void;
  setViewMode: (v: "2d" | "3d") => void;
  selectPresetScenario: (templateId: string) => void;
  selectSurpriseScenario: (difficulty: AcademyDifficulty, customSeed?: number) => void;
  setDifficulty: (difficulty: AcademyDifficulty) => void;
  setGuidedTimeScale: (scale: 0.5 | 1) => void;

  startPracticeShift: (mode: "guided" | "challenge", skipCountdown?: boolean) => void;
  skipCountdown: () => void;
  tickCountdown: () => void;
  advanceExerciseClock: (dtMs: number) => void;
  pauseExercise: (reason?: "manual" | "visibility" | "real_ward_emergency") => void;
  resumeExercise: () => void;
  abandonExercise: () => void;
  dismissRealWardNotice: () => void;

  selectCaseToInspect: (caseId: string | null) => void;
  requestGuidedHint: () => void;
  submitTraineeAction: (params: {
    caseId: string;
    seatId: AcademySeatId;
    action: AcademyActionKind;
    nurseIndex?: number;
  }) => { accepted: boolean; feedback: string };

  // Sample review, Decision Replay & Interactive Retry
  openSampleReview: () => void;
  openExampleRetryComparison: () => void;
  openAttemptReview: (attemptId: string) => void;
  setCompareAttemptId: (attemptId: string | null) => void;
  setReplayCursorMs: (ms: number) => void;
  setReplayPlaying: (playing: boolean) => void;
  setReplaySpeed: (speed: 0.5 | 1 | 2 | 4) => void;
  playReplayWindow: (startMs: number, endMs: number) => void;
  stepReplayDecision: (dir: -1 | 1) => void;
  jumpToFirstMissedCue: () => void;
  tickReplayClock: (dtMs: number) => void;

  retryFromDecision: (opts: {
    sourceAttemptId: string;
    cutTimeMs: number;
    cutInputSeq?: number;
    mode?: "guided" | "challenge";
  }) => void;
  repeatSameShift: (mode?: "guided" | "challenge") => void;
  startNewSurpriseShift: (mode?: "guided" | "challenge") => void;
  returnToBriefing: () => void;
  clearAcademyHistory: () => void;
  resetSession: () => void;
}

function buildScenarioByTemplateId(templateId: string): AcademyScenarioSpec {
  switch (templateId) {
    case "quiet-waiting-room":
      return createQuietWaitingRoomScenario();
    case "two-calls-at-once":
      return createTwoCallsAtOnceScenario();
    case "interrupted-handoff":
      return createInterruptedHandoffScenario();
    default:
      return createEightSeatsTwoNursesScenario();
  }
}

function makeAttemptId(prefix = "att"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildCompletedAttempt(params: {
  attemptId: string;
  label: string;
  originKind: AcademyCompletedAttempt["originKind"];
  parentAttemptId: string | null;
  branchedFromMs: number | null;
  mode: AcademyMode;
  timeScale: number;
  pausedCount: number;
  interruptedCount: number;
  hintsUsed: number;
  scenario: AcademyScenarioSpec;
  inputs: AcademyTraineeInput[];
  atMs: number;
  isIncomplete: boolean;
}): AcademyCompletedAttempt {
  const evaluated = evaluateAcademyAttempt(params.scenario, params.inputs, params.atMs);
  const score = scoreAcademyAttempt(params.scenario, evaluated, {
    isIncomplete: params.isIncomplete,
  });
  return {
    attemptId: params.attemptId,
    label: params.label,
    originKind: params.originKind,
    parentAttemptId: params.parentAttemptId,
    branchedFromMs: params.branchedFromMs,
    mode: params.mode,
    timeScale: params.timeScale,
    pausedCount: params.pausedCount,
    interruptedCount: params.interruptedCount,
    hintsUsed: params.hintsUsed,
    completedAtIso: new Date().toISOString(),
    scenario: params.scenario,
    inputs: params.inputs.map((i) => ({ ...i })),
    evaluated,
    score,
  };
}

function appendHistoryBounded(
  history: AcademyCompletedAttempt[],
  next: AcademyCompletedAttempt,
  pinnedParentId: string | null,
): AcademyCompletedAttempt[] {
  const deduped = [next, ...history.filter((h) => h.attemptId !== next.attemptId)];
  if (deduped.length <= ACADEMY_CONFIG.maxSessionHistory) return deduped;
  const top = deduped.slice(0, ACADEMY_CONFIG.maxSessionHistory);
  if (pinnedParentId && !top.some((h) => h.attemptId === pinnedParentId)) {
    const parent = deduped.find((h) => h.attemptId === pinnedParentId);
    if (parent) return [...top.slice(0, ACADEMY_CONFIG.maxSessionHistory - 1), parent];
  }
  return top;
}

function createInitialState() {
  const scenario = createEightSeatsTwoNursesScenario();
  return {
    isOpen: false,
    phase: "briefing" as AcademyLifecyclePhase,
    mode: "guided" as AcademyMode,
    difficulty: "standard" as AcademyDifficulty,
    selectedTemplateId: scenario.templateId,
    scenario,
    attemptId: makeAttemptId("att"),
    originKind: "trainee" as AcademyCompletedAttempt["originKind"],
    parentAttemptId: null as string | null,
    branchedFromMs: null as number | null,
    exerciseMs: 0,
    countdownRemainingSec: ACADEMY_CONFIG.countdownSec,
    timeScale: 1,
    pausedCount: 0,
    interruptedCount: 0,
    interruptedByRealWard: false,
    hintsUsed: 0,
    hintVisible: false,
    viewMode: "2d" as "2d" | "3d",
    inputs: [] as AcademyTraineeInput[],
    nextInputSeq: 1,
    evaluated: evaluateAcademyAttempt(scenario, [], 0),
    inspectedCaseId: null as string | null,
    lastFeedback: null as AcademyStoreState["lastFeedback"],
    activeReviewAttemptId: null as string | null,
    compareAttemptId: null as string | null,
    replayPlaying: false,
    replaySpeed: 1 as 0.5 | 1 | 2 | 4,
    replayCursorMs: 0,
    replayWindowEndMs: null as number | null,
    history: [] as AcademyCompletedAttempt[],
  };
}

export const useAcademyStore = create<AcademyStoreState>((set, get) => ({
  ...createInitialState(),

  openAcademy: () => set({ isOpen: true, interruptedByRealWard: false }),

  closeAcademy: () => {
    const st = get();
    if (st.phase === "running") {
      set({ isOpen: false, phase: "paused", pausedCount: st.pausedCount + 1, replayPlaying: false });
    } else {
      set({ isOpen: false, replayPlaying: false });
    }
  },

  setViewMode: (viewMode) => set({ viewMode }),

  selectPresetScenario: (templateId) => {
    const scenario = buildScenarioByTemplateId(templateId);
    set({
      selectedTemplateId: templateId,
      scenario,
      difficulty: scenario.difficulty,
      phase: "briefing",
      exerciseMs: 0,
      inputs: [],
      nextInputSeq: 1,
      evaluated: evaluateAcademyAttempt(scenario, [], 0),
      inspectedCaseId: null,
      lastFeedback: null,
      replayPlaying: false,
    });
  },

  selectSurpriseScenario: (difficulty, customSeed) => {
    const seed = customSeed ?? Math.floor(10000 + Math.random() * 89999);
    const scenario = generateSurpriseScenario(seed, difficulty);
    set({
      selectedTemplateId: "surprise",
      difficulty,
      scenario,
      phase: "briefing",
      exerciseMs: 0,
      inputs: [],
      nextInputSeq: 1,
      evaluated: evaluateAcademyAttempt(scenario, [], 0),
      inspectedCaseId: null,
      lastFeedback: null,
      replayPlaying: false,
    });
  },

  setDifficulty: (difficulty) => {
    const st = get();
    if (st.selectedTemplateId === "surprise") {
      get().selectSurpriseScenario(difficulty);
    } else {
      set({ difficulty });
    }
  },

  setGuidedTimeScale: (scale) => set({ timeScale: scale }),

  startPracticeShift: (mode, skipCountdown = false) => {
    const st = get();
    const scenario = st.scenario;
    const scale = mode === "challenge" ? 1 : st.timeScale === 0.5 ? 0.5 : 1;
    set({
      isOpen: true,
      mode,
      phase: skipCountdown ? "running" : "countdown",
      countdownRemainingSec: ACADEMY_CONFIG.countdownSec,
      attemptId: makeAttemptId("att"),
      originKind: "trainee",
      parentAttemptId: null,
      branchedFromMs: null,
      exerciseMs: 0,
      timeScale: scale,
      pausedCount: 0,
      interruptedCount: 0,
      interruptedByRealWard: false,
      hintsUsed: 0,
      hintVisible: false,
      inputs: [],
      nextInputSeq: 1,
      evaluated: evaluateAcademyAttempt(scenario, [], 0),
      inspectedCaseId: null,
      lastFeedback: null,
      replayPlaying: false,
      activeReviewAttemptId: null,
      compareAttemptId: null,
    });
  },

  skipCountdown: () => {
    if (get().phase === "countdown") set({ phase: "running", countdownRemainingSec: 0 });
  },

  tickCountdown: () => {
    const st = get();
    if (st.phase !== "countdown") return;
    if (st.countdownRemainingSec <= 1) {
      set({ phase: "running", countdownRemainingSec: 0 });
    } else {
      set({ countdownRemainingSec: st.countdownRemainingSec - 1 });
    }
  },

  advanceExerciseClock: (dtMs) => {
    const st = get();
    if (st.phase !== "running" || !st.isOpen) return;
    const scaledDt = Math.max(0, Math.round(dtMs * st.timeScale));
    if (scaledDt === 0) return;

    const nextMs = Math.min(st.scenario.durationMs, st.exerciseMs + scaledDt);
    const prevVisibleCount = Object.values(st.evaluated.cases).filter((c) => c.visible).length;
    const evaluated = evaluateAcademyAttempt(st.scenario, st.inputs, nextMs);
    const nextVisibleCount = Object.values(evaluated.cases).filter((c) => c.visible).length;

    // Clear obstructive guided hint when a brand new cue arrives
    const clearHint = nextVisibleCount > prevVisibleCount;

    if (nextMs >= st.scenario.durationMs) {
      const completed = buildCompletedAttempt({
        attemptId: st.attemptId,
        label:
          st.originKind === "practice_retry"
            ? `Practice retry (from ${Math.floor((st.branchedFromMs ?? 0) / 1000)}s)`
            : `${st.mode === "challenge" ? "Challenge" : "Guided"} attempt`,
        originKind: st.originKind,
        parentAttemptId: st.parentAttemptId,
        branchedFromMs: st.branchedFromMs,
        mode: st.mode,
        timeScale: st.timeScale,
        pausedCount: st.pausedCount,
        interruptedCount: st.interruptedCount,
        hintsUsed: st.hintsUsed,
        scenario: st.scenario,
        inputs: st.inputs,
        atMs: st.scenario.durationMs,
        isIncomplete: false,
      });

      set({
        exerciseMs: st.scenario.durationMs,
        evaluated,
        phase: "review",
        hintVisible: false,
        activeReviewAttemptId: completed.attemptId,
        compareAttemptId: st.parentAttemptId,
        replayCursorMs: st.scenario.durationMs,
        replayPlaying: false,
        history: appendHistoryBounded(st.history, completed, st.parentAttemptId),
      });
      return;
    }

    set({
      exerciseMs: nextMs,
      evaluated,
      hintVisible: clearHint ? false : st.hintVisible,
    });
  },

  pauseExercise: (reason = "manual") => {
    const st = get();
    if (st.phase !== "running" && st.phase !== "countdown") return;
    set({
      phase: "paused",
      pausedCount: st.pausedCount + 1,
      interruptedCount: reason === "manual" ? st.interruptedCount : st.interruptedCount + 1,
      interruptedByRealWard: reason === "real_ward_emergency" ? true : st.interruptedByRealWard,
    });
  },

  resumeExercise: () => {
    const st = get();
    if (st.phase !== "paused") return;
    set({ phase: "running", interruptedByRealWard: false });
  },

  abandonExercise: () => {
    const st = get();
    if (st.phase !== "running" && st.phase !== "paused" && st.phase !== "countdown") return;
    const abandoned = buildCompletedAttempt({
      attemptId: st.attemptId,
      label: "Incomplete attempt",
      originKind: st.originKind,
      parentAttemptId: st.parentAttemptId,
      branchedFromMs: st.branchedFromMs,
      mode: st.mode,
      timeScale: st.timeScale,
      pausedCount: st.pausedCount,
      interruptedCount: st.interruptedCount,
      hintsUsed: st.hintsUsed,
      scenario: st.scenario,
      inputs: st.inputs,
      atMs: st.exerciseMs,
      isIncomplete: true,
    });
    set({
      phase: "abandoned",
      activeReviewAttemptId: abandoned.attemptId,
      compareAttemptId: null,
      replayCursorMs: st.exerciseMs,
      replayPlaying: false,
      history: appendHistoryBounded(st.history, abandoned, null),
    });
  },

  dismissRealWardNotice: () => set({ interruptedByRealWard: false }),

  selectCaseToInspect: (caseId) => {
    const st = get();
    if (!caseId) {
      set({ inspectedCaseId: null });
      return;
    }
    const c = st.evaluated.cases[caseId];
    if (!c || !c.visible) return;
    set({ inspectedCaseId: caseId });
    // Record inspect event once if running
    if (st.phase === "running" && c.inspectedAtMs === null) {
      get().submitTraineeAction({
        caseId,
        seatId: c.spec.seatId,
        action: "inspect",
      });
    }
  },

  requestGuidedHint: () => {
    const st = get();
    if (st.mode !== "guided") return;
    set({ hintVisible: true, hintsUsed: st.hintsUsed + 1 });
  },

  submitTraineeAction: ({ caseId, seatId, action, nurseIndex }) => {
    const st = get();
    if (st.phase !== "running") {
      return { accepted: false, feedback: "Resume the shift before taking actions." };
    }

    const input: AcademyTraineeInput = {
      inputId: `in-${st.attemptId}-${st.nextInputSeq}`,
      seq: st.nextInputSeq,
      atMs: st.exerciseMs,
      caseId,
      seatId,
      action,
      nurseIndex,
    };

    const nextInputs = [...st.inputs, input];
    const nextEval = evaluateAcademyAttempt(st.scenario, nextInputs, st.exerciseMs);
    const wasRejected = nextEval.rejectedInputs.find((r) => r.input.inputId === input.inputId);

    if (wasRejected) {
      set({
        inputs: nextInputs,
        nextInputSeq: st.nextInputSeq + 1,
        evaluated: nextEval,
        lastFeedback: { tone: "warn", text: wasRejected.reason },
      });
      return { accepted: false, feedback: wasRejected.reason };
    }

    const latestLog = [...nextEval.log].reverse().find((l) => l.inputSeq === input.seq);
    const feedbackText =
      st.mode === "challenge"
        ? latestLog?.label ?? "Action recorded."
        : latestLog
          ? `${latestLog.label} — ${latestLog.detail}`
          : "Action recorded.";

    set({
      inputs: nextInputs,
      nextInputSeq: st.nextInputSeq + 1,
      evaluated: nextEval,
      lastFeedback:
        action === "inspect"
          ? st.lastFeedback
          : { tone: latestLog?.isExtraAssignment ? "warn" : "ok", text: feedbackText },
    });
    return { accepted: true, feedback: feedbackText };
  },

  openSampleReview: () => {
    const scenario = createEightSeatsTwoNursesScenario();
    const sampleInputs = createSampleAttemptInputs();
    const sampleAttempt = buildCompletedAttempt({
      attemptId: "sample-eight-seats-v1",
      label: "Sample attempt (80/100)",
      originKind: "sample_attempt",
      parentAttemptId: null,
      branchedFromMs: null,
      mode: "replay",
      timeScale: 1,
      pausedCount: 0,
      interruptedCount: 0,
      hintsUsed: 0,
      scenario,
      inputs: sampleInputs,
      atMs: scenario.durationMs,
      isIncomplete: false,
    });

    const st = get();
    set({
      isOpen: true,
      scenario,
      selectedTemplateId: scenario.templateId,
      phase: "review",
      mode: "replay",
      activeReviewAttemptId: sampleAttempt.attemptId,
      compareAttemptId: null,
      replayCursorMs: scenario.durationMs,
      replayPlaying: false,
      replayWindowEndMs: null,
      history: appendHistoryBounded(st.history, sampleAttempt, null),
    });
  },

  openExampleRetryComparison: () => {
    const st = get();
    const scenario = createEightSeatsTwoNursesScenario();
    let sample = st.history.find((h) => h.attemptId === "sample-eight-seats-v1");
    if (!sample) {
      sample = buildCompletedAttempt({
        attemptId: "sample-eight-seats-v1",
        label: "Sample attempt (80/100)",
        originKind: "sample_attempt",
        parentAttemptId: null,
        branchedFromMs: null,
        mode: "replay",
        timeScale: 1,
        pausedCount: 0,
        interruptedCount: 0,
        hintsUsed: 0,
        scenario,
        inputs: createSampleAttemptInputs(),
        atMs: scenario.durationMs,
        isIncomplete: false,
      });
    }
    const exampleRetry = buildCompletedAttempt({
      attemptId: "example-retry-0014-v1",
      label: "Example retry from 00:14 (100/100)",
      originKind: "example_retry",
      parentAttemptId: sample.attemptId,
      branchedFromMs: 14_000,
      mode: "replay",
      timeScale: 1,
      pausedCount: 0,
      interruptedCount: 0,
      hintsUsed: 0,
      scenario,
      inputs: createExampleRetryInputs(),
      atMs: scenario.durationMs,
      isIncomplete: false,
    });

    let nextHistory = appendHistoryBounded(st.history, sample, null);
    nextHistory = appendHistoryBounded(nextHistory, exampleRetry, sample.attemptId);

    set({
      isOpen: true,
      scenario,
      phase: "review",
      mode: "replay",
      activeReviewAttemptId: exampleRetry.attemptId,
      compareAttemptId: sample.attemptId,
      replayCursorMs: scenario.durationMs,
      replayPlaying: false,
      replayWindowEndMs: null,
      history: nextHistory,
    });
  },

  openAttemptReview: (attemptId) => {
    const found = get().history.find((h) => h.attemptId === attemptId);
    if (!found) return;
    set({
      phase: found.score.isIncomplete ? "abandoned" : "review",
      mode: "replay",
      scenario: found.scenario,
      activeReviewAttemptId: found.attemptId,
      compareAttemptId: found.parentAttemptId,
      replayCursorMs: found.evaluated.atMs,
      replayPlaying: false,
      replayWindowEndMs: null,
    });
  },

  setCompareAttemptId: (attemptId) => set({ compareAttemptId: attemptId }),

  setReplayCursorMs: (ms) => {
    const st = get();
    const active = st.history.find((h) => h.attemptId === st.activeReviewAttemptId);
    const maxMs = active ? active.evaluated.atMs : st.scenario.durationMs;
    set({
      replayCursorMs: Math.max(0, Math.min(maxMs, Math.round(ms))),
      replayWindowEndMs: null,
    });
  },

  setReplayPlaying: (playing) => set({ replayPlaying: playing }),

  setReplaySpeed: (speed) => set({ replaySpeed: speed }),

  playReplayWindow: (startMs, endMs) => {
    set({
      replayCursorMs: Math.max(0, Math.round(startMs)),
      replayWindowEndMs: Math.round(endMs),
      replayPlaying: true,
      replaySpeed: 2,
    });
  },

  stepReplayDecision: (dir) => {
    const st = get();
    const active = st.history.find((h) => h.attemptId === st.activeReviewAttemptId);
    if (!active) return;
    const times = Array.from(
      new Set(
        active.evaluated.log
          .filter((l) => l.kind === "cue_appeared" || l.kind === "trainee_action" || l.kind === "action_rejected")
          .map((l) => l.atMs),
      ),
    ).sort((a, b) => a - b);
    if (times.length === 0) return;
    const cur = st.replayCursorMs;
    const next =
      dir > 0
        ? times.find((t) => t > cur) ?? active.evaluated.atMs
        : [...times].reverse().find((t) => t < cur) ?? 0;
    set({ replayCursorMs: next, replayPlaying: false, replayWindowEndMs: null });
  },

  jumpToFirstMissedCue: () => {
    const st = get();
    const active = st.history.find((h) => h.attemptId === st.activeReviewAttemptId);
    if (!active) return;
    const target =
      active.score.ledger.find((i) => i.status === "missed") ??
      active.score.ledger.find((i) => i.status === "late");
    if (target) {
      set({ replayCursorMs: target.onsetMs, replayPlaying: false, replayWindowEndMs: null });
    }
  },

  tickReplayClock: (dtMs) => {
    const st = get();
    if (!st.replayPlaying || !st.isOpen) return;
    const active = st.history.find((h) => h.attemptId === st.activeReviewAttemptId);
    if (!active) {
      set({ replayPlaying: false });
      return;
    }
    const cap = st.replayWindowEndMs ?? active.evaluated.atMs;
    const next = st.replayCursorMs + Math.round(dtMs * st.replaySpeed);
    if (next >= cap) {
      set({ replayCursorMs: cap, replayPlaying: false, replayWindowEndMs: null });
    } else {
      set({ replayCursorMs: next });
    }
  },

  retryFromDecision: ({ sourceAttemptId, cutTimeMs, cutInputSeq, mode = "guided" }) => {
    const st = get();
    const source = st.history.find((h) => h.attemptId === sourceAttemptId);
    if (!source) return;

    const keptInputs = branchInputsBefore(source.inputs, cutTimeMs, cutInputSeq);
    const maxSeq = keptInputs.reduce((acc, i) => Math.max(acc, i.seq), 0);
    const evaluated = evaluateAcademyAttempt(source.scenario, keptInputs, cutTimeMs);

    set({
      isOpen: true,
      scenario: source.scenario,
      phase: "running",
      mode,
      attemptId: makeAttemptId("retry"),
      originKind: "practice_retry",
      parentAttemptId: source.attemptId,
      branchedFromMs: cutTimeMs,
      exerciseMs: cutTimeMs,
      timeScale: 1,
      pausedCount: 0,
      interruptedCount: 0,
      interruptedByRealWard: false,
      hintsUsed: 0,
      hintVisible: false,
      inputs: keptInputs,
      nextInputSeq: maxSeq + 1,
      evaluated,
      inspectedCaseId: null,
      lastFeedback: {
        tone: "info",
        text: `Branched from ${Math.floor(cutTimeMs / 1000)} s — original attempt preserved. Your choices from here are live.`,
      },
      replayPlaying: false,
    });
  },

  repeatSameShift: (mode = "guided") => {
    get().startPracticeShift(mode, true);
  },

  startNewSurpriseShift: (mode = "challenge") => {
    get().selectSurpriseScenario(get().difficulty);
    get().startPracticeShift(mode, false);
  },

  returnToBriefing: () => {
    const st = get();
    set({
      phase: "briefing",
      exerciseMs: 0,
      inputs: [],
      nextInputSeq: 1,
      evaluated: evaluateAcademyAttempt(st.scenario, [], 0),
      inspectedCaseId: null,
      lastFeedback: null,
      replayPlaying: false,
    });
  },

  clearAcademyHistory: () =>
    set({
      history: [],
      activeReviewAttemptId: null,
      compareAttemptId: null,
      phase: "briefing",
      replayPlaying: false,
    }),

  resetSession: () => set(createInitialState()),
}));
