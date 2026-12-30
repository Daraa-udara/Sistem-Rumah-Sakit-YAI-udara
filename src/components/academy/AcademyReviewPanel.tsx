"use client";

import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  FastForward,
  History,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ACADEMY_CONFIG } from "@/lib/academy/config";
import {
  compareAcademyAttempts,
  evaluateAcademyAttempt,
  formatExerciseClock,
  formatSecPrecise,
  scoreAcademyAttempt,
} from "@/lib/academy/engine";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";
import AcademyRoom2D from "./AcademyRoom2D";

const AcademyRoom3D = lazy(() => import("./AcademyRoom3D"));

export default function AcademyReviewPanel() {
  const history = useAcademyStore((s) => s.history);
  const activeReviewAttemptId = useAcademyStore((s) => s.activeReviewAttemptId);
  const compareAttemptId = useAcademyStore((s) => s.compareAttemptId);
  const replayPlaying = useAcademyStore((s) => s.replayPlaying);
  const replaySpeed = useAcademyStore((s) => s.replaySpeed);
  const replayCursorMs = useAcademyStore((s) => s.replayCursorMs);
  const viewMode = useAcademyStore((s) => s.viewMode);

  const setViewMode = useAcademyStore((s) => s.setViewMode);
  const setCompareAttemptId = useAcademyStore((s) => s.setCompareAttemptId);
  const setReplayCursorMs = useAcademyStore((s) => s.setReplayCursorMs);
  const setReplayPlaying = useAcademyStore((s) => s.setReplayPlaying);
  const setReplaySpeed = useAcademyStore((s) => s.setReplaySpeed);
  const playReplayWindow = useAcademyStore((s) => s.playReplayWindow);
  const stepReplayDecision = useAcademyStore((s) => s.stepReplayDecision);
  const jumpToFirstMissedCue = useAcademyStore((s) => s.jumpToFirstMissedCue);
  const openExampleRetryComparison = useAcademyStore((s) => s.openExampleRetryComparison);
  const openAttemptReview = useAcademyStore((s) => s.openAttemptReview);
  const retryFromDecision = useAcademyStore((s) => s.retryFromDecision);
  const repeatSameShift = useAcademyStore((s) => s.repeatSameShift);
  const startNewSurpriseShift = useAcademyStore((s) => s.startNewSurpriseShift);
  const returnToBriefing = useAcademyStore((s) => s.returnToBriefing);
  const clearAcademyHistory = useAcademyStore((s) => s.clearAcademyHistory);

  const [selectedReplayCaseId, setSelectedReplayCaseId] = useState<string | null>(null);
  const [expandedCoachId, setExpandedCoachId] = useState<string | null>(null);

  const activeAttempt = useMemo(
    () => history.find((h) => h.attemptId === activeReviewAttemptId) ?? history[0] ?? null,
    [history, activeReviewAttemptId],
  );

  const compareBase = useMemo(
    () =>
      compareAttemptId
        ? history.find((h) => h.attemptId === compareAttemptId) ?? null
        : null,
    [history, compareAttemptId],
  );

  // Playback animation loop strictly for Decision Replay
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);

  useEffect(() => {
    if (!replayPlaying) {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }
    lastTsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTsRef.current));
      lastTsRef.current = now;
      useAcademyStore.getState().tickReplayClock(dt);
      if (useAcademyStore.getState().replayPlaying) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    };
  }, [replayPlaying]);

  // Deterministic room & score-so-far evaluated strictly at `replayCursorMs` (zero future leak!)
  const cursorEval = useMemo(() => {
    if (!activeAttempt) return null;
    return evaluateAcademyAttempt(
      activeAttempt.scenario,
      activeAttempt.inputs,
      replayCursorMs,
    );
  }, [activeAttempt, replayCursorMs]);

  const cursorScore = useMemo(() => {
    if (!activeAttempt || !cursorEval) return null;
    const isEnd = replayCursorMs >= activeAttempt.evaluated.atMs && !activeAttempt.score.isIncomplete;
    return scoreAcademyAttempt(activeAttempt.scenario, cursorEval, {
      isIncomplete: !isEnd,
    });
  }, [activeAttempt, cursorEval, replayCursorMs]);

  const comparison = useMemo(() => {
    if (!activeAttempt || !compareBase || activeAttempt.attemptId === compareBase.attemptId) {
      return null;
    }
    return compareAcademyAttempts(compareBase, activeAttempt);
  }, [activeAttempt, compareBase]);

  if (!activeAttempt || !cursorEval || !cursorScore) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
        No completed practice shift selected.
      </div>
    );
  }

  const finalScore = activeAttempt.score;
  const durationMs = activeAttempt.scenario.durationMs;
  const isSampleAttempt = activeAttempt.originKind === "sample_attempt";
  const primaryCoach = finalScore.coachingPoints[0] ?? null;

  return (
    <div className="space-y-4" data-academy-review="true">
      {/* 1. Debrief Headline & Final Score Strip */}
      <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-indigo-800">
                {activeAttempt.originKind === "sample_attempt"
                  ? "SAMPLE ATTEMPT"
                  : activeAttempt.originKind === "example_retry"
                    ? "EXAMPLE RETRY"
                    : activeAttempt.originKind === "practice_retry"
                      ? "PRACTICE RETRY"
                      : `${activeAttempt.mode.toUpperCase()} RUN`}
              </span>
              {finalScore.isIncomplete && (
                <span className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-amber-900">
                  INCOMPLETE (ENDED AT {formatExerciseClock(finalScore.elapsedMs)})
                </span>
              )}
              {activeAttempt.pausedCount > 0 && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                  Paused {activeAttempt.pausedCount}×
                </span>
              )}
              <span className="font-mono text-[10px] text-slate-500">
                {activeAttempt.scenario.templateId} · {activeAttempt.scenario.version} · Seed #{activeAttempt.scenario.seed} · {activeAttempt.timeScale}×
              </span>
            </div>
            <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
              {activeAttempt.label} — {activeAttempt.scenario.name}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => repeatSameShift("guided")}
              className="btn-ghost !py-1.5 !text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Same shift again
            </button>
            <button
              type="button"
              onClick={() => startNewSurpriseShift("challenge")}
              className="btn-primary !py-1.5 !text-xs"
            >
              <Sparkles className="h-3.5 w-3.5" />
              New surprise shift
            </button>
            <button
              type="button"
              onClick={returnToBriefing}
              className="btn-ghost !py-1.5 !text-xs"
            >
              Briefing
            </button>
          </div>
        </div>

        {/* Key Computed Measures Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 font-mono text-xs tabular-nums">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5">
            <div className="text-[10px] uppercase text-indigo-700">Exercise Score</div>
            <div className="mt-0.5 text-xl font-extrabold text-indigo-950" data-academy-final-score="true">
              {finalScore.isIncomplete ? "Incomplete" : `${finalScore.totalScore}/100`}
            </div>
            <div className="text-[10px] text-indigo-700">
              +{finalScore.rawEarnedPoints} pts −{finalScore.penaltyPoints} pen
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Code Blues</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900">
              {finalScore.codeBlueAssigned}/{finalScore.codeBlueTotal}
            </div>
            <div className="text-[10px] text-slate-600">
              {finalScore.codeBlueWithin10s}/{finalScore.codeBlueTotal} &le;10s · {finalScore.codeBlueMissed} missed
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Mean CB Assign</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900">
              {formatSecPrecise(finalScore.meanCodeBlueAssignMs)}
            </div>
            <div className="text-[10px] text-slate-600">Cue to assignment</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Extra Assigns</div>
            <div
              className={`mt-0.5 text-lg font-extrabold ${
                finalScore.extraAssignmentsCount > 0 ? "text-amber-700" : "text-emerald-700"
              }`}
            >
              {finalScore.extraAssignmentsCount}
            </div>
            <div className="text-[10px] text-slate-600">Review-only seats</div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Nurse Busy Time</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900">
              {Math.round(finalScore.totalNurseBusyMs / 1000)} s
            </div>
            <div className="text-[10px] text-slate-600">
              of {Math.round(finalScore.availableNurseMs / 1000)} nurse-s
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            <div className="text-[10px] uppercase text-slate-500">Utilization</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900">
              {finalScore.utilizationPct.toFixed(1)}%
            </div>
            <div className="text-[10px] text-slate-600">Descriptive only</div>
          </div>
        </div>
      </div>

      {/* 2. Signature Interactive Coaching: "Why did A4 wait?" + Replay 21s + Retry from 00:14 + View Example Retry */}
      {primaryCoach && (
        <div
          data-academy-coaching-card={primaryCoach.id}
          className="rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                One Decision To Practice Next
              </span>
              <h4 className="font-display text-base font-extrabold text-slate-950">
                {primaryCoach.title}
              </h4>
              <p className="mt-0.5 text-xs text-slate-700">{primaryCoach.whatHappened}</p>
            </div>

            <button
              type="button"
              data-academy-why-toggle="true"
              onClick={() =>
                setExpandedCoachId(expandedCoachId === primaryCoach.id ? null : primaryCoach.id)
              }
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              {expandedCoachId === primaryCoach.id ? "Show evidence" : "Hide evidence"}
            </button>
          </div>

          {/* Evidence-linked decision steps (expanded by default; toggleable) */}
          {expandedCoachId !== primaryCoach.id && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-white p-3">
              {primaryCoach.evidenceSteps.map((step, idx) => (
                <div
                  key={idx}
                  className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-800"
                >
                  <div>
                    <span className="font-mono font-extrabold text-indigo-700">
                      {formatExerciseClock(step.atMs)}
                    </span>{" "}
                    · {step.text}
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplayCursorMs(step.atMs)}
                    className="font-mono text-[10.5px] font-bold text-sky-700 hover:underline cursor-pointer shrink-0"
                  >
                    Show decision →
                  </button>
                </div>
              ))}
              <p className="pt-1.5 border-t border-slate-100 text-[11px] font-medium text-slate-600">
                Practice suggestion: {primaryCoach.practiceSuggestion}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-academy-replay-window-btn="true"
              onClick={() =>
                playReplayWindow(primaryCoach.replayWindowStartMs, primaryCoach.replayWindowEndMs)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 text-indigo-600" />
              Replay these {Math.max(1, Math.round((primaryCoach.replayWindowEndMs - primaryCoach.replayWindowStartMs) / 1000))} seconds
            </button>

            <button
              type="button"
              data-academy-retry-from-btn="true"
              onClick={() =>
                retryFromDecision({
                  sourceAttemptId: activeAttempt.attemptId,
                  cutTimeMs: primaryCoach.retryFromMs,
                  cutInputSeq: primaryCoach.retryBeforeInputSeq,
                  mode: "guided",
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry from {formatExerciseClock(primaryCoach.retryFromMs)} (Try it myself)
            </button>

            {isSampleAttempt && (
              <button
                type="button"
                data-academy-view-example-retry="true"
                onClick={openExampleRetryComparison}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
              >
                <Columns2 className="h-3.5 w-3.5" />
                View example retry &amp; compare
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3. Side-by-Side Attempt Comparison (Original vs. Retry / Example Retry) */}
      {comparison && compareBase && comparison.compatible && (
        <div
          data-academy-comparison="true"
          className="rounded-xl border-2 border-emerald-300 bg-white overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 bg-emerald-50/70 px-4 py-2.5">
            <div>
              <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-900">
                <Columns2 className="h-3.5 w-3.5" />
                Aligned Attempt Comparison (Identical Schedule &amp; Staffing)
              </div>
              <p className="text-xs text-emerald-950">
                Comparing <strong>{compareBase.label}</strong> vs. <strong>{activeAttempt.label}</strong>
                {activeAttempt.branchedFromMs !== null
                  ? ` (branched from ${formatExerciseClock(activeAttempt.branchedFromMs)})`
                  : ""}
                . Note: score differences reflect all timing changes made after the branch point.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCompareAttemptId(null)}
              className="rounded-md border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-900 cursor-pointer"
            >
              Close comparison
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
                  <th className="px-4 py-2 font-sans">Measure</th>
                  <th className="px-3 py-2">{compareBase.label}</th>
                  <th className="px-3 py-2">{activeAttempt.label}</th>
                  <th className="px-3 py-2">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="px-4 py-2 font-sans font-semibold text-slate-700">Score</td>
                  <td className="px-3 py-2">{compareBase.score.totalScore}/100</td>
                  <td className="px-3 py-2 font-bold text-emerald-800">{activeAttempt.score.totalScore}/100</td>
                  <td className={`px-3 py-2 font-bold ${comparison.scoreDelta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                    {comparison.scoreDelta > 0 ? `+${comparison.scoreDelta}` : comparison.scoreDelta} pts
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-sans font-semibold text-slate-700">Code Blues within 10 s</td>
                  <td className="px-3 py-2">
                    {compareBase.score.codeBlueWithin10s}/{compareBase.score.codeBlueTotal}
                  </td>
                  <td className="px-3 py-2 font-bold">
                    {activeAttempt.score.codeBlueWithin10s}/{activeAttempt.score.codeBlueTotal}
                  </td>
                  <td className="px-3 py-2 font-semibold">
                    {comparison.codeBlueWithin10sDelta > 0
                      ? `+${comparison.codeBlueWithin10sDelta}`
                      : comparison.codeBlueWithin10sDelta}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2 font-sans font-semibold text-slate-700">Mean Code Blue time to assign</td>
                  <td className="px-3 py-2">{formatSecPrecise(compareBase.score.meanCodeBlueAssignMs)}</td>
                  <td className="px-3 py-2 font-bold">{formatSecPrecise(activeAttempt.score.meanCodeBlueAssignMs)}</td>
                  <td
                    className={`px-3 py-2 font-bold ${
                      (comparison.meanCodeBlueAssignDeltaMs ?? 0) <= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {comparison.meanCodeBlueAssignDeltaMs !== null
                      ? `${comparison.meanCodeBlueAssignDeltaMs > 0 ? "+" : ""}${formatSecPrecise(comparison.meanCodeBlueAssignDeltaMs)}`
                      : "—"}
                  </td>
                </tr>
                {comparison.perCase
                  .filter((pc) => pc.kind === "code_blue")
                  .map((pc) => {
                    const bLedger = compareBase.score.ledger.find((l) => l.caseId === pc.caseId);
                    const cLedger = activeAttempt.score.ledger.find((l) => l.caseId === pc.caseId);
                    return (
                      <tr key={pc.caseId} className="bg-slate-50/40">
                        <td className="px-4 py-2 font-sans text-slate-700">
                          {pc.seatId} assign / 0-free wait / arrival
                        </td>
                        <td className="px-3 py-2">
                          {formatSecPrecise(bLedger?.timeToActionMs ?? null)} / {formatSecPrecise(bLedger?.zeroFreeNurseWaitMs ?? null)} / {formatSecPrecise(bLedger?.cueToArrivalMs ?? null)}
                        </td>
                        <td className="px-3 py-2 font-bold">
                          {formatSecPrecise(cLedger?.timeToActionMs ?? null)} / {formatSecPrecise(cLedger?.zeroFreeNurseWaitMs ?? null)} / {formatSecPrecise(cLedger?.cueToArrivalMs ?? null)}
                        </td>
                        <td className="px-3 py-2 font-semibold text-emerald-700">
                          {pc.assignDeltaMs !== null
                            ? `${pc.assignDeltaMs > 0 ? "+" : ""}${formatSecPrecise(pc.assignDeltaMs)}`
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                <tr>
                  <td className="px-4 py-2 font-sans font-semibold text-slate-700">
                    Extra assignments / Busy time / Utilization
                  </td>
                  <td className="px-3 py-2">
                    {compareBase.score.extraAssignmentsCount} · {Math.round(compareBase.score.totalNurseBusyMs / 1000)} s · {compareBase.score.utilizationPct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2 font-bold">
                    {activeAttempt.score.extraAssignmentsCount} · {Math.round(activeAttempt.score.totalNurseBusyMs / 1000)} s · {activeAttempt.score.utilizationPct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2">
                    {Math.round(comparison.totalBusyDeltaMs / 1000)} s ({comparison.utilizationDeltaPct > 0 ? "+" : ""}{comparison.utilizationDeltaPct.toFixed(1)} pp)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Synchronized Decision Replay Room + Nurse Gantt Timeline */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!replayPlaying && replayCursorMs >= activeAttempt.evaluated.atMs) {
                  setReplayCursorMs(0);
                }
                setReplayPlaying(!replayPlaying);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              {replayPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {replayPlaying ? "Pause" : "Play replay"}
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 font-mono text-[11px]">
              {ACADEMY_CONFIG.replaySpeeds.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setReplaySpeed(sp)}
                  className={`rounded px-2 py-0.5 font-bold cursor-pointer ${
                    replaySpeed === sp ? "bg-indigo-600 text-white" : "text-slate-600"
                  }`}
                >
                  {sp}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => stepReplayDecision(-1)}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => stepReplayDecision(1)}
              className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 cursor-pointer"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={jumpToFirstMissedCue}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 cursor-pointer"
            >
              <FastForward className="h-3 w-3" />
              First late/missed
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-800 tabular-nums">
              Score at {formatExerciseClock(replayCursorMs)}: {cursorScore.totalScore} pts
            </span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
              {(["2d", "3d"] as const).map((vm) => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => setViewMode(vm)}
                  className={`rounded-md px-2 py-0.5 uppercase cursor-pointer ${
                    viewMode === vm ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600"
                  }`}
                >
                  {vm}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scrubber Slider */}
        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
          <span className="w-14 font-bold text-indigo-700">{formatExerciseClock(replayCursorMs)}</span>
          <input
            type="range"
            min={0}
            max={activeAttempt.evaluated.atMs}
            step={500}
            value={replayCursorMs}
            onChange={(e) => setReplayCursorMs(Number(e.target.value))}
            aria-label="Decision replay seek slider"
            className="flex-1 accent-indigo-600 cursor-pointer"
          />
          <span className="w-14 text-right text-slate-500">{formatExerciseClock(durationMs)}</span>
        </div>

        {/* Synchronized Room + Per-Nurse Gantt Timelines */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            {viewMode === "3d" ? (
              <Suspense
                fallback={
                  <div className="grid h-[310px] place-items-center rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-slate-500">
                    Loading 3D replay room…
                  </div>
                }
              >
                <AcademyRoom3D
                  evaluated={cursorEval}
                  selectedCaseId={selectedReplayCaseId}
                  onSelectCase={setSelectedReplayCaseId}
                />
              </Suspense>
            ) : (
              <AcademyRoom2D
                evaluated={cursorEval}
                selectedCaseId={selectedReplayCaseId}
                onSelectCase={setSelectedReplayCaseId}
              />
            )}
          </div>

          {/* Per-Nurse Activity Timeline + Decisions up to cursor */}
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase text-slate-600">
                <span>Virtual Nurse Timelines (0–{Math.round(durationMs / 1000)} s)</span>
                <span>{finalScore.utilizationPct.toFixed(1)}% util</span>
              </div>
              {Array.from({ length: activeAttempt.scenario.nurseCount }, (_, idx) => {
                const nIdx = idx + 1;
                const ivs = activeAttempt.evaluated.nurseIntervals.filter(
                  (iv) => iv.nurseIndex === nIdx && iv.assignedMs <= replayCursorMs,
                );
                const cursorPct = (replayCursorMs / Math.max(1, durationMs)) * 100;
                return (
                  <div key={nIdx} className="flex items-center gap-2">
                    <span
                      className={`w-6 font-mono text-[11px] font-extrabold ${
                        nIdx === 1 ? "text-indigo-700" : "text-teal-700"
                      }`}
                    >
                      N{nIdx}
                    </span>
                    <div className="relative h-5 flex-1 rounded bg-white border border-slate-200 overflow-hidden">
                      {ivs.map((iv, k) => {
                        const left = (iv.assignedMs / durationMs) * 100;
                        const clippedEnd = Math.min(replayCursorMs, iv.freeMs, durationMs);
                        const w = Math.max(1, ((clippedEnd - iv.assignedMs) / durationMs) * 100);
                        return (
                          <div
                            key={k}
                            title={`N${nIdx} · ${iv.seatId}: ${formatExerciseClock(iv.assignedMs)} → ${formatExerciseClock(iv.freeMs)}`}
                            style={{ left: `${left}%`, width: `${w}%` }}
                            className={`absolute top-0 bottom-0 flex items-center justify-center px-1 font-mono text-[9px] font-bold text-white truncate ${
                              iv.isExtraAssignment
                                ? "bg-amber-600"
                                : iv.cueKind === "code_blue"
                                  ? "bg-rose-600"
                                  : "bg-indigo-600"
                            }`}
                          >
                            {iv.seatId}
                          </div>
                        );
                      })}
                      {/* Playhead needle */}
                      <div
                        style={{ left: `${cursorPct}%` }}
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-900 pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Event Log up to cursor (click any decision to retry from before it!) */}
            <div className="max-h-[210px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 space-y-1">
              <div className="font-mono text-[10px] font-bold uppercase text-slate-500 px-1">
                Events up to {formatExerciseClock(replayCursorMs)}
              </div>
              {cursorEval.log.map((entry) => (
                <div
                  key={entry.seq}
                  className={`flex items-start justify-between gap-2 rounded-lg px-2 py-1 text-[11px] ${
                    entry.kind === "action_rejected"
                      ? "bg-amber-50 text-amber-950"
                      : entry.isExtraAssignment
                        ? "bg-amber-50/80 text-amber-950"
                        : entry.kind === "cue_appeared"
                          ? "bg-slate-50 text-slate-900 font-semibold"
                          : "text-slate-700"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-indigo-700 mr-1.5">
                      {formatExerciseClock(entry.atMs)}
                    </span>
                    <span>{entry.label}</span>
                  </div>
                  {entry.kind === "trainee_action" && entry.action !== "inspect" && (
                    <button
                      type="button"
                      onClick={() =>
                        retryFromDecision({
                          sourceAttemptId: activeAttempt.attemptId,
                          cutTimeMs: entry.atMs,
                          cutInputSeq: entry.inputSeq,
                          mode: "guided",
                        })
                      }
                      className="shrink-0 font-mono text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                    >
                      Retry here
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Complete Points Ledger (Includes Zero-Credit / Missed Objectives) */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-slate-800">
            Complete Exercise Points Ledger
          </span>
          <span className="font-mono text-[10.5px] text-slate-500">
            Derived purely from recorded event log · Speed bonus &le; 10.000 s
          </span>
        </div>
        <table className="w-full min-w-[600px] text-left text-xs font-mono tabular-nums">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-[10px] uppercase text-slate-500">
              <th className="px-4 py-2 font-sans">Objective</th>
              <th className="px-3 py-2">Cue</th>
              <th className="px-3 py-2">Time to Action</th>
              <th className="px-3 py-2">0-Free Nurse Wait</th>
              <th className="px-3 py-2">Modeled Arrival</th>
              <th className="px-3 py-2">Points</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {finalScore.ledger.map((row) => (
              <tr key={row.caseId}>
                <td className="px-4 py-2 font-sans font-semibold text-slate-800">{row.label}</td>
                <td className="px-3 py-2 text-slate-600">{formatExerciseClock(row.onsetMs)}</td>
                <td className="px-3 py-2 font-bold text-slate-900">
                  {formatSecPrecise(row.timeToActionMs)}
                </td>
                <td className="px-3 py-2 text-slate-700">
                  {row.kind === "code_blue" || row.kind === "discomfort"
                    ? formatSecPrecise(row.zeroFreeNurseWaitMs)
                    : "—"}
                </td>
                <td className="px-3 py-2 text-slate-700">
                  {row.cueToArrivalMs !== null ? `${formatSecPrecise(row.cueToArrivalMs)} (${formatExerciseClock(row.modeledArrivalMs ?? 0)})` : "—"}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded px-1.5 py-0.5 font-bold ${
                      row.status === "on_time"
                        ? "bg-emerald-50 text-emerald-700"
                        : row.status === "late"
                          ? "bg-amber-50 text-amber-800"
                          : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {row.baseEarned + row.bonusEarned}/{row.baseMax + row.bonusMax}
                  </span>
                </td>
              </tr>
            ))}
            {finalScore.penaltyPoints > 0 && (
              <tr className="bg-amber-50/40">
                <td colSpan={5} className="px-4 py-2 font-sans font-semibold text-amber-900">
                  Extra nurse assignments on review-only cases ({finalScore.extraAssignmentsCount})
                </td>
                <td className="px-3 py-2 font-bold text-rose-700">−{finalScore.penaltyPoints}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 6. Session-Only Attempt History (Latest 5 Attempts) */}
      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-slate-700">
              <History className="h-3.5 w-3.5 text-indigo-600" />
              Session Practice History ({history.length}/{ACADEMY_CONFIG.maxSessionHistory} · Local only)
            </span>
            <button
              type="button"
              onClick={clearAcademyHistory}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Clear Academy history
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.map((att) => {
              const isCur = att.attemptId === activeAttempt.attemptId;
              const canCompare =
                !isCur &&
                att.scenario.templateId === activeAttempt.scenario.templateId &&
                att.scenario.seed === activeAttempt.scenario.seed;
              return (
                <div
                  key={att.attemptId}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    isCur ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openAttemptReview(att.attemptId)}
                    className="font-semibold text-slate-900 hover:text-indigo-700 cursor-pointer"
                  >
                    {att.label} ({att.score.isIncomplete ? "Incomplete" : `${att.score.totalScore}/100`})
                  </button>
                  {canCompare && (
                    <button
                      type="button"
                      onClick={() => setCompareAttemptId(att.attemptId)}
                      className="inline-flex items-center gap-0.5 rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    >
                      Compare
                      <ArrowRight className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
