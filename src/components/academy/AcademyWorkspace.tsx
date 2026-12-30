"use client";

import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  HelpCircle,
  Pause,
  Play,
  ShieldAlert,
  Shuffle,
  SkipForward,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { computeAcademyNurseRoute } from "@/lib/academy/routes";
import { formatExerciseClock } from "@/lib/academy/engine";
import { ACADEMY_PRESET_SCENARIOS } from "@/lib/academy/scenarios";
import { useAcademyStore } from "@/lib/academy/useAcademyStore";
import AcademyRoom2D from "./AcademyRoom2D";
import AcademyReviewPanel from "./AcademyReviewPanel";

const AcademyRoom3D = lazy(() => import("./AcademyRoom3D"));

interface AcademyWorkspaceProps {
  liveWardAlertCount: number;
  onReturnToWard: () => void;
}

export default function AcademyWorkspace({
  liveWardAlertCount,
  onReturnToWard,
}: AcademyWorkspaceProps) {
  const isOpen = useAcademyStore((s) => s.isOpen);
  const phase = useAcademyStore((s) => s.phase);
  const mode = useAcademyStore((s) => s.mode);
  const difficulty = useAcademyStore((s) => s.difficulty);
  const selectedTemplateId = useAcademyStore((s) => s.selectedTemplateId);
  const scenario = useAcademyStore((s) => s.scenario);
  const exerciseMs = useAcademyStore((s) => s.exerciseMs);
  const countdownRemainingSec = useAcademyStore((s) => s.countdownRemainingSec);
  const timeScale = useAcademyStore((s) => s.timeScale);
  const evaluated = useAcademyStore((s) => s.evaluated);
  const inspectedCaseId = useAcademyStore((s) => s.inspectedCaseId);
  const hintVisible = useAcademyStore((s) => s.hintVisible);
  const lastFeedback = useAcademyStore((s) => s.lastFeedback);
  const viewMode = useAcademyStore((s) => s.viewMode);
  const interruptedByRealWard = useAcademyStore((s) => s.interruptedByRealWard);

  const store = useAcademyStore;
  const [confirmEndEarly, setConfirmEndEarly] = useState(false);
  const [showMobileMap, setShowMobileMap] = useState(false);

  const presetSpecs = useMemo(() => ACADEMY_PRESET_SCENARIOS.map((fn) => fn()), []);

  // Countdown 1s timer
  useEffect(() => {
    if (!isOpen || phase !== "countdown") return;
    const id = setInterval(() => store.getState().tickCountdown(), 1000);
    return () => clearInterval(id);
  }, [isOpen, phase, store]);

  // Monotonic integer-ms exercise clock loop (zero drift, auto-pauses when tab hides!)
  const rafRef = useRef<number | null>(null);
  const lastPerfRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen || phase !== "running") {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      return;
    }

    lastPerfRef.current = performance.now();
    const tick = (now: number) => {
      const dtMs = Math.min(120, Math.max(0, now - lastPerfRef.current));
      lastPerfRef.current = now;
      store.getState().advanceExerciseClock(dtMs);
      if (store.getState().phase === "running" && store.getState().isOpen) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    const onVisibility = () => {
      if (document.visibilityState === "hidden" && store.getState().phase === "running") {
        store.getState().pauseExercise("visibility");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isOpen, phase, store]);

  if (!isOpen) return null;

  const visibleCases = Object.values(evaluated.cases)
    .filter((c) => c.visible)
    .sort((a, b) => {
      const aDone = a.fulfilledAtMs !== null ? 1 : 0;
      const bDone = b.fulfilledAtMs !== null ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      const rank = (k: string) => (k === "code_blue" ? 0 : k === "discomfort" ? 1 : 2);
      const rDiff = rank(a.spec.kind) - rank(b.spec.kind);
      return rDiff !== 0 ? rDiff : a.spec.onsetMs - b.spec.onsetMs;
    });

  const activeCase =
    (inspectedCaseId && evaluated.cases[inspectedCaseId]?.visible
      ? evaluated.cases[inspectedCaseId]
      : visibleCases[0]) ?? null;

  const freeNurses = evaluated.nurses.filter((n) => n.status === "free");
  const nextFreeNurse =
    freeNurses.length === 0
      ? [...evaluated.nurses]
          .filter((n) => n.freeMs !== null)
          .sort((a, b) => (a.freeMs ?? Infinity) - (b.freeMs ?? Infinity))[0] ?? null
      : null;

  return (
    <section
      data-academy-workspace="true"
      data-academy-phase={phase}
      aria-label="WatchGuard Academy — Emergency Training Mode"
      className="scroll-mt-16 rounded-2xl border-2 border-indigo-400/80 bg-white shadow-sm overflow-hidden"
    >
      {/* Persistent Training Isolation Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-300 bg-indigo-950 px-4 py-2 text-white">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-indigo-400/50 bg-indigo-600/40 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-indigo-100">
            <GraduationCap className="h-3.5 w-3.5" />
            TRAINING · SIMULATED PATIENTS · NO REAL DISPATCH
          </span>
          <span className="text-xs font-bold text-indigo-100 hidden sm:inline">
            WatchGuard Academy
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${
              liveWardAlertCount > 0 ? "bg-rose-600 text-white" : "bg-slate-800 text-slate-200"
            }`}
          >
            Ward alerts: {liveWardAlertCount}
          </span>
          <button
            type="button"
            onClick={onReturnToWard}
            className="inline-flex items-center gap-1 rounded-md border border-indigo-400/40 bg-indigo-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-800 cursor-pointer"
          >
            <ArrowLeft className="h-3 w-3" />
            Return to ward
          </button>
          <button
            type="button"
            onClick={() => store.getState().closeAcademy()}
            aria-label="Close WatchGuard Academy"
            className="rounded-md p-1 text-indigo-200 hover:bg-indigo-900 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Real Ward Emergency Interruption Guard */}
      {interruptedByRealWard && (
        <div
          data-academy-real-ward-interrupt="true"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-950"
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
            New real ward Code Blue detected — training paused automatically so live triage takes priority.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onReturnToWard}
              className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
            >
              Go to Live Ward
            </button>
            <button
              type="button"
              onClick={() => store.getState().resumeExercise()}
              className="rounded-lg border border-rose-300 bg-white px-3 py-1 text-[11px] font-semibold text-rose-800 cursor-pointer"
            >
              Resume training explicitly
            </button>
          </div>
        </div>
      )}

      <div className="p-4 space-y-4">
        {/* ==================== PHASE 1: BRIEFING ==================== */}
        {phase === "briefing" && (
          <div className="space-y-4" data-academy-briefing="true">
            {/* Primary 3 Action CTAs */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
              <div className="max-w-xl space-y-1">
                <h2 className="font-display text-lg font-extrabold text-slate-950">
                  Practice Operating WatchGuard Under Live Resource Limits
                </h2>
                <p className="text-xs leading-relaxed text-slate-700">
                  Manage eight simulated seats and two virtual nurses (<strong>N1</strong> &amp; <strong>N2</strong>) as unexpected cues arrive. Exercise rules teach software workflow only — never medical certification or clinical evaluation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-academy-start-guided="true"
                  onClick={() => store.getState().startPracticeShift("guided")}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start guided shift
                </button>
                <button
                  type="button"
                  data-academy-start-challenge="true"
                  onClick={() => store.getState().startPracticeShift("challenge")}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Challenge (1×)
                </button>
                <button
                  type="button"
                  data-academy-sample-review="true"
                  onClick={() => store.getState().openSampleReview()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-4 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-50 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Watch a sample review
                </button>
              </div>
            </div>

            {/* Scenario Selector (4 Authored Templates + Surprise Me) */}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {presetSpecs.map((sc) => {
                const active = selectedTemplateId === sc.templateId;
                return (
                  <button
                    key={sc.templateId}
                    type="button"
                    data-academy-scenario={sc.templateId}
                    onClick={() => store.getState().selectPresetScenario(sc.templateId)}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-300"
                        : "border-slate-200 bg-white hover:border-indigo-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] font-bold uppercase text-indigo-700">
                        {Math.round(sc.durationMs / 1000)}s · {sc.nurseCount} nurses
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600 uppercase">
                        {sc.difficulty}
                      </span>
                    </div>
                    <div className="mt-1 font-display text-sm font-bold text-slate-950">
                      {sc.name}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600">{sc.subtitle}</p>
                  </button>
                );
              })}

              {/* Surprise Me Seeded Generator Card */}
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  selectedTemplateId === "surprise"
                    ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-300"
                    : "border-slate-200 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 font-display text-sm font-bold text-slate-950">
                    <Shuffle className="h-3.5 w-3.5 text-indigo-600" />
                    Surprise me
                  </span>
                  <span className="font-mono text-[10px] text-indigo-700 font-bold">Seeded</span>
                </div>
                <p className="text-[11px] leading-snug text-slate-600">
                  Unseen seat IDs, cue order &amp; timing generated before start.
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    data-academy-surprise="standard"
                    onClick={() => store.getState().selectSurpriseScenario("standard")}
                    className={`flex-1 rounded-lg border py-1 text-[10.5px] font-bold cursor-pointer ${
                      selectedTemplateId === "surprise" && difficulty === "standard"
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    Standard
                  </button>
                  <button
                    type="button"
                    data-academy-surprise="busy"
                    onClick={() => store.getState().selectSurpriseScenario("busy")}
                    className={`flex-1 rounded-lg border py-1 text-[10.5px] font-bold cursor-pointer ${
                      selectedTemplateId === "surprise" && difficulty === "busy"
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    Busy shift
                  </button>
                </div>
              </div>
            </div>

            {/* Selected Scenario Briefing & Published Rubric (Zero upcoming cue spoilers!) */}
            <div className="grid gap-4 lg:grid-cols-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <div className="space-y-2">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                  Selected Exercise · {scenario.templateId} ({scenario.version} · Seed #{scenario.seed})
                </div>
                <h3 className="font-display text-base font-bold text-slate-950">{scenario.name}</h3>
                <p className="leading-relaxed text-slate-700">{scenario.learningGoal}</p>
                <div className="flex flex-wrap items-center gap-2 pt-1 font-mono text-[11px] text-slate-700">
                  <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                    Duration: {Math.round(scenario.durationMs / 1000)} s
                  </span>
                  <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                    Staff: {scenario.nurseCount} virtual nurses (N1, N2)
                  </span>
                  <span className="rounded bg-white border border-slate-200 px-2 py-0.5">
                    Guided speed:
                    <button
                      type="button"
                      onClick={() => store.getState().setGuidedTimeScale(0.5)}
                      className={`ml-1.5 rounded px-1.5 font-bold cursor-pointer ${timeScale === 0.5 ? "bg-indigo-600 text-white" : "text-slate-600"}`}
                    >
                      0.5×
                    </button>
                    <button
                      type="button"
                      onClick={() => store.getState().setGuidedTimeScale(1)}
                      className={`ml-1 rounded px-1.5 font-bold cursor-pointer ${timeScale === 1 ? "bg-indigo-600 text-white" : "text-slate-600"}`}
                    >
                      1×
                    </button>
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Published Scoring Rubric (0–100 pts)
                </div>
                <ul className="space-y-1 text-[11.5px] text-slate-700">
                  {scenario.rubricSummary.map((line, i) => (
                    <li key={i} className="flex items-start gap-1.5">
                      <span className="mt-1 h-1.5 w-1.5 rounded-full bg-indigo-500 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* ==================== PHASE 2: COUNTDOWN ==================== */}
        {phase === "countdown" && (
          <div
            data-academy-countdown="true"
            className="flex flex-col items-center justify-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50/60 py-10 text-center"
          >
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-indigo-700">
              {mode === "challenge" ? "Challenge Shift (1× · No Hints)" : `Guided Practice (${timeScale}×)`} · {scenario.name}
            </span>
            <div className="font-display text-5xl font-black text-indigo-900 tabular-nums">
              {countdownRemainingSec}
            </div>
            <p className="text-xs text-slate-600">
              Eight seats neutral · N1 &amp; N2 available at frontdesk. Timer starts when countdown completes.
            </p>
            <button
              type="button"
              data-academy-skip-countdown="true"
              onClick={() => store.getState().skipCountdown()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
            >
              <SkipForward className="h-3.5 w-3.5" />
              Skip countdown &amp; start now
            </button>
          </div>
        )}

        {/* ==================== PHASE 3: ACTIVE SHIFT (RUNNING / PAUSED) ==================== */}
        {(phase === "running" || phase === "paused") && (
          <div className="space-y-3.5" data-academy-active-shift="true">
            {/* Exercise Clock & Mode Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-md bg-indigo-600 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-white">
                  {mode === "challenge" ? "CHALLENGE · 1×" : `GUIDED · ${timeScale}×`}
                </span>
                <span className="font-mono text-sm font-extrabold text-slate-950 tabular-nums" data-academy-clock="true">
                  {formatExerciseClock(exerciseMs)} / {formatExerciseClock(scenario.durationMs)}
                </span>
                <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
                  {scenario.name}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {mode === "guided" && (
                  <>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 font-mono text-[11px]">
                      {([0.5, 1] as const).map((sp) => (
                        <button
                          key={sp}
                          type="button"
                          onClick={() => store.getState().setGuidedTimeScale(sp)}
                          className={`rounded px-2 py-0.5 font-bold cursor-pointer ${
                            timeScale === sp ? "bg-indigo-600 text-white" : "text-slate-600"
                          }`}
                        >
                          {sp}×
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => store.getState().requestGuidedHint()}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 cursor-pointer"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      Hint
                    </button>
                  </>
                )}

                <button
                  type="button"
                  data-academy-pause-btn="true"
                  onClick={() =>
                    phase === "running"
                      ? store.getState().pauseExercise("manual")
                      : store.getState().resumeExercise()
                  }
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  {phase === "running" ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {phase === "running" ? "Pause" : "Resume"}
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmEndEarly(true)}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  End early
                </button>
              </div>
            </div>

            {/* Confirmed Early Exit Dialog */}
            {confirmEndEarly && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
                <span>
                  End this practice shift early? It will be marked <strong>Incomplete</strong> (unseen future cues excluded).
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmEndEarly(false);
                      store.getState().abandonExercise();
                    }}
                    className="rounded-lg bg-amber-700 px-3 py-1 font-bold text-white cursor-pointer"
                  >
                    Confirm End Early
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEndEarly(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1 font-semibold text-slate-700 cursor-pointer"
                  >
                    Keep Practicing
                  </button>
                </div>
              </div>
            )}

            {/* Guided Hint Banner (never shown in Challenge mode; clears automatically on new cue) */}
            {mode === "guided" && hintVisible && activeCase && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
                <strong>Guided hint ({activeCase.spec.seatId}):</strong> {activeCase.spec.guidedHint}
              </div>
            )}

            {/* Latest Action Feedback Banner */}
            {lastFeedback && (
              <div
                data-academy-feedback="true"
                className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  lastFeedback.tone === "warn"
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : lastFeedback.tone === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                      : "border-indigo-200 bg-indigo-50 text-indigo-950"
                }`}
              >
                {lastFeedback.text}
              </div>
            )}

            {/* Paused Mask Overlay in Challenge Mode (prevents studying frozen cues while paused) */}
            {phase === "paused" && mode === "challenge" ? (
              <div
                data-academy-paused-mask="true"
                className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-slate-100 py-14 text-center"
              >
                <Pause className="h-8 w-8 text-slate-500" />
                <div className="font-display text-base font-bold text-slate-900">
                  Challenge Shift Paused at {formatExerciseClock(exerciseMs)}
                </div>
                <p className="text-xs text-slate-600">
                  Decision controls are masked while paused in Challenge mode.
                </p>
                <button
                  type="button"
                  onClick={() => store.getState().resumeExercise()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Resume Challenge
                </button>
              </div>
            ) : (
              /* Main Active Shift Split: Mobile prioritizes Incident + Staff + Actions ABOVE collapsible room! */
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
                {/* Right on Desktop / Top on Mobile: Incident List & Deliberate Action Panel */}
                <div className="order-1 lg:order-2 space-y-3">
                  {/* Available Nurses Strip */}
                  <div
                    data-academy-nurse-status="true"
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="font-bold text-slate-800">
                        Available nurses: {freeNurses.length}/{scenario.nurseCount}
                      </span>
                      {nextFreeNurse && nextFreeNurse.freeMs !== null && (
                        <span className="font-bold text-rose-700 tabular-nums">
                          Next free: {nextFreeNurse.label} ·{" "}
                          {Math.max(0, Math.ceil((nextFreeNurse.freeMs - exerciseMs) / 1000))} s
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                      {evaluated.nurses.map((n) => (
                        <div
                          key={n.nurseIndex}
                          className={`rounded-lg border px-2.5 py-1.5 ${
                            n.status === "free"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                              : "border-slate-200 bg-white text-slate-700"
                          }`}
                        >
                          <div className="font-extrabold">
                            {n.label} · {n.status === "free" ? "FREE" : `${n.seatId} (${n.status.replace("_", " ")})`}
                          </div>
                          <div className="text-[10px] opacity-80">
                            {n.status === "free"
                              ? "Ready at frontdesk"
                              : `Busy until ${formatExerciseClock(n.freeMs ?? 0)}`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Active Visible Cases Switcher */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                        Visible Waiting Room Cues ({visibleCases.length})
                      </span>
                    </div>

                    {visibleCases.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                        All 8 seats currently neutral. Watch the waiting room for incoming cues…
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {visibleCases.map((c) => {
                          const isSel = activeCase?.spec.caseId === c.spec.caseId;
                          const done = c.fulfilledAtMs !== null;
                          return (
                            <button
                              key={c.spec.caseId}
                              type="button"
                              data-academy-case-pill={c.spec.seatId}
                              onClick={() => store.getState().selectCaseToInspect(c.spec.caseId)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                                isSel
                                  ? "border-indigo-600 bg-indigo-600 text-white"
                                  : done
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : c.spec.kind === "code_blue"
                                      ? "border-rose-300 bg-rose-50 text-rose-800"
                                      : "border-slate-200 bg-slate-50 text-slate-800"
                              }`}
                            >
                              <span>{c.spec.seatId}</span>
                              <span className="font-mono text-[10px]">
                                {done
                                  ? "✓"
                                  : c.spec.kind === "code_blue"
                                    ? "CODE BLUE"
                                    : c.spec.kind.replace("_", " ")}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Selected Case Detail & Deliberate Action Buttons */}
                    {activeCase && (
                      <div
                        data-academy-case-detail={activeCase.spec.seatId}
                        className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-display text-sm font-extrabold text-slate-950">
                              {activeCase.spec.seatId} · {activeCase.spec.title}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {activeCase.spec.sourceLabel}
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-bold text-slate-700 tabular-nums shrink-0">
                            <Clock className="inline h-3 w-3 mr-0.5" />
                            {Math.max(0, Math.floor((exerciseMs - activeCase.spec.onsetMs) / 1000))} s ago
                          </span>
                        </div>

                        <p className="text-xs leading-relaxed text-slate-700">
                          {activeCase.spec.cueSummary}
                        </p>

                        <div className="grid grid-cols-3 gap-1.5 font-mono text-[10.5px] text-slate-700">
                          <div className="rounded bg-white border border-slate-200 px-2 py-1">
                            EAR: <strong>{activeCase.spec.syntheticMetrics.ear.toFixed(2)}</strong>
                          </div>
                          <div className="rounded bg-white border border-slate-200 px-2 py-1">
                            Tilt: <strong>{activeCase.spec.syntheticMetrics.headTiltDeg}°</strong>
                          </div>
                          <div className="rounded bg-white border border-slate-200 px-2 py-1">
                            Pain: <strong>{activeCase.spec.syntheticMetrics.painScore}%</strong>
                          </div>
                        </div>

                        {/* Deliberate Primary Actions (>= 44px touch targets) */}
                        <div className="space-y-2 pt-1">
                          {activeCase.spec.expectedAction === "record_review" && (
                            <button
                              type="button"
                              data-academy-action="record_review"
                              disabled={phase !== "running" || activeCase.fulfilledAtMs !== null}
                              onClick={() =>
                                store.getState().submitTraineeAction({
                                  caseId: activeCase.spec.caseId,
                                  seatId: activeCase.spec.seatId,
                                  action: "record_review",
                                })
                              }
                              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {activeCase.fulfilledAtMs !== null
                                ? `Review recorded at ${formatExerciseClock(activeCase.fulfilledAtMs)}`
                                : `Record review on ${activeCase.spec.seatId}`}
                            </button>
                          )}

                          {activeCase.spec.expectedAction === "log_check" && (
                            <button
                              type="button"
                              data-academy-action="log_check"
                              disabled={phase !== "running" || activeCase.fulfilledAtMs !== null}
                              onClick={() =>
                                store.getState().submitTraineeAction({
                                  caseId: activeCase.spec.caseId,
                                  seatId: activeCase.spec.seatId,
                                  action: "log_check",
                                })
                              }
                              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {activeCase.fulfilledAtMs !== null
                                ? `Simulated check logged at ${formatExerciseClock(activeCase.fulfilledAtMs)}`
                                : `Log simulated check on ${activeCase.spec.seatId}`}
                            </button>
                          )}

                          {activeCase.spec.expectedAction === "acknowledge_request" && (
                            <button
                              type="button"
                              data-academy-action="acknowledge_request"
                              disabled={phase !== "running" || activeCase.fulfilledAtMs !== null}
                              onClick={() =>
                                store.getState().submitTraineeAction({
                                  caseId: activeCase.spec.caseId,
                                  seatId: activeCase.spec.seatId,
                                  action: "acknowledge_request",
                                })
                              }
                              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {activeCase.fulfilledAtMs !== null
                                ? `Training request acknowledged at ${formatExerciseClock(activeCase.fulfilledAtMs)}`
                                : `Acknowledge training request (${activeCase.spec.seatId})`}
                            </button>
                          )}

                          {activeCase.spec.expectedAction === "record_signal_gap" && (
                            <button
                              type="button"
                              data-academy-action="record_signal_gap"
                              disabled={phase !== "running" || activeCase.fulfilledAtMs !== null}
                              onClick={() =>
                                store.getState().submitTraineeAction({
                                  caseId: activeCase.spec.caseId,
                                  seatId: activeCase.spec.seatId,
                                  action: "record_signal_gap",
                                })
                              }
                              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {activeCase.fulfilledAtMs !== null
                                ? `Signal gap recorded at ${formatExerciseClock(activeCase.fulfilledAtMs)}`
                                : `Record signal gap (${activeCase.spec.seatId})`}
                            </button>
                          )}

                          {/* Deliberate Per-Nurse Assignment Buttons (Primary OR Optional Extra Check) */}
                          {(activeCase.spec.expectedAction === "assign_nurse" ||
                            activeCase.spec.allowOptionalExtraAssign) && (
                            <div className="space-y-1.5 pt-1 border-t border-slate-200">
                              <div className="flex items-center justify-between text-[10.5px] text-slate-600">
                                <span className="font-semibold">
                                  {activeCase.spec.allowOptionalExtraAssign
                                    ? "Optional extra check (review-only seat):"
                                    : `Assign virtual nurse to ${activeCase.spec.seatId}:`}
                                </span>
                                <span className="font-mono">
                                  Walk {computeAcademyNurseRoute(activeCase.spec.seatId).oneWayTravelSec}s × 2 +{" "}
                                  {Math.round((activeCase.spec.taskDurationMs ?? 16_000) / 1000)}s task
                                </span>
                              </div>
                              {activeCase.spec.allowOptionalExtraAssign && mode === "guided" && (
                                <p className="text-[10.5px] text-amber-800">
                                  Guided note: sending a nurse to a review-only seat ties them up for{" "}
                                  {computeAcademyNurseRoute(activeCase.spec.seatId).oneWayTravelSec * 2 +
                                    Math.round((activeCase.spec.taskDurationMs ?? 14_000) / 1000)}
                                  s and deducts 10 exercise points.
                                </p>
                              )}
                              <div className="grid grid-cols-2 gap-2">
                                {evaluated.nurses.map((nurse) => {
                                  const isBusy = nurse.status !== "free";
                                  const alreadyAssigned =
                                    activeCase.spec.expectedAction === "assign_nurse"
                                      ? activeCase.assignedAtMs !== null
                                      : activeCase.extraAssignmentAtMs !== null;
                                  return (
                                    <button
                                      key={nurse.nurseIndex}
                                      type="button"
                                      data-academy-assign-nurse={nurse.nurseIndex}
                                      disabled={phase !== "running" || alreadyAssigned}
                                      onClick={() =>
                                        store.getState().submitTraineeAction({
                                          caseId: activeCase.spec.caseId,
                                          seatId: activeCase.spec.seatId,
                                          action: "assign_nurse",
                                          nurseIndex: nurse.nurseIndex,
                                        })
                                      }
                                      className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-2 py-1.5 text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 ${
                                        isBusy
                                          ? "border-slate-300 bg-slate-100 text-slate-600"
                                          : activeCase.spec.kind === "code_blue"
                                            ? "border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
                                            : activeCase.spec.allowOptionalExtraAssign
                                              ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                              : "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700"
                                      }`}
                                    >
                                      <span className="inline-flex items-center gap-1">
                                        <UserCheck className="h-3.5 w-3.5" />
                                        Assign {nurse.label} → {activeCase.spec.seatId}
                                      </span>
                                      <span className="font-mono text-[9.5px] opacity-85">
                                        {isBusy
                                          ? `Busy until ${formatExerciseClock(nurse.freeMs ?? 0)}`
                                          : "Available now"}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Left on Desktop / Collapsible below Actions on Mobile: 2D / 3D Waiting Room */}
                <div className="order-2 lg:order-1 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setShowMobileMap((v) => !v)}
                      className="lg:hidden rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                    >
                      {showMobileMap ? "Hide training room map" : "Show training room map"}
                    </button>
                    <div className="hidden lg:flex items-center gap-2 text-xs font-bold text-slate-800">
                      <span>Simulated Waiting Room (8 Seats)</span>
                    </div>
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold">
                      {(["2d", "3d"] as const).map((vm) => (
                        <button
                          key={vm}
                          type="button"
                          data-academy-view-toggle={vm}
                          onClick={() => store.getState().setViewMode(vm)}
                          className={`rounded-md px-2.5 py-0.5 uppercase cursor-pointer ${
                            viewMode === vm ? "bg-white text-indigo-700 shadow-2xs" : "text-slate-600"
                          }`}
                        >
                          {vm}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={showMobileMap ? "block" : "hidden lg:block"}>
                    {viewMode === "3d" ? (
                      <Suspense
                        fallback={
                          <div className="grid h-[310px] place-items-center rounded-xl border border-slate-200 bg-slate-50 text-xs font-mono text-slate-500">
                            Loading 3D Academy Waiting Room…
                          </div>
                        }
                      >
                        <AcademyRoom3D
                          evaluated={evaluated}
                          selectedCaseId={activeCase?.spec.caseId ?? null}
                          onSelectCase={(id) => store.getState().selectCaseToInspect(id)}
                        />
                      </Suspense>
                    ) : (
                      <AcademyRoom2D
                        evaluated={evaluated}
                        selectedCaseId={activeCase?.spec.caseId ?? null}
                        onSelectCase={(id) => store.getState().selectCaseToInspect(id)}
                      />
                    )}
                  </div>

                  {/* Growing Horizontal Activity Timeline (only shows events that have occurred!) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-slate-700">
                      <span className="font-bold uppercase text-slate-500">Timeline:</span>
                      {evaluated.log.length === 0 ? (
                        <span className="text-slate-400">00:00 Shift started — awaiting cues</span>
                      ) : (
                        evaluated.log.slice(-6).map((l) => (
                          <span
                            key={l.seq}
                            className={`rounded border px-1.5 py-0.5 ${
                              l.kind === "action_rejected"
                                ? "border-amber-300 bg-amber-50 text-amber-900"
                                : l.kind === "cue_appeared"
                                  ? "border-indigo-200 bg-white text-indigo-900 font-semibold"
                                  : "border-slate-200 bg-white text-slate-700"
                            }`}
                          >
                            {formatExerciseClock(l.atMs)} {l.label}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== PHASE 4: REVIEW / REPLAY / ABANDONED ==================== */}
        {(phase === "review" || phase === "completed" || phase === "abandoned") && (
          <AcademyReviewPanel />
        )}
      </div>
    </section>
  );
}
