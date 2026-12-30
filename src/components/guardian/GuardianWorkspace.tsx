"use client";

import React, { memo, useCallback, useEffect, useMemo, useRef } from "react";
import {
  Activity,
  AlertTriangle,
  Box,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  History,
  Info,
  Layers,
  Pause,
  Play,
  RefreshCcw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SunDim,
  Undo2,
  X,
} from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { GUARDIAN_SEAT_IDS } from "@/lib/guardian/signalMachine";
import {
  SIGNAL_DEMO_DURATION_SEC,
  SIGNAL_DEMO_STAGES,
} from "@/lib/guardian/signalDemo";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import type {
  GuardianSeatSignalSnapshot,
  GuardianStripCellState,
} from "@/lib/guardian/signalTypes";
import GuardianPlan2D from "./GuardianPlan2D";

function formatAgeSec(nowMs: number, pastMs: number | null): string {
  if (pastMs === null) return "No reliable view yet";
  const sec = Math.max(0, Math.floor((nowMs - pastMs) / 1000));
  if (sec < 1) return "Just now";
  if (sec < 60) return `${sec} s ago`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s ago`;
}

function formatDurationSec(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 60) return `${sec} s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

function stripCellColor(state: GuardianStripCellState): string {
  switch (state) {
    case "tracking":
      return "bg-teal-500";
    case "limited":
      return "bg-amber-400";
    case "lost":
      return "bg-rose-500";
    case "stalled":
      return "bg-rose-700";
    case "low_light":
      return "bg-yellow-400";
    case "checking":
      return "bg-sky-400";
    case "inactive":
      return "bg-slate-200";
    default:
      return "bg-slate-100 border border-slate-200/70";
  }
}

function seatSymbol(snap: GuardianSeatSignalSnapshot): { symbol: string; toneClass: string } {
  if (snap.headlineCode === "tracking" && !snap.lowLightActive) {
    return { symbol: "●", toneClass: "border-teal-300 bg-teal-50 text-teal-800" };
  }
  if (snap.headlineCode === "tracking_limited" || snap.headlineCode === "analysis_delayed" || snap.headlineCode === "startup_delay" || snap.lowLightActive) {
    return { symbol: "◐", toneClass: "border-amber-300 bg-amber-50 text-amber-900" };
  }
  if (
    snap.headlineCode === "tracking_lost" ||
    snap.headlineCode === "frames_stalled" ||
    snap.headlineCode === "permission_denied" ||
    snap.headlineCode === "track_ended" ||
    snap.headlineCode === "source_error" ||
    snap.headlineCode === "model_error"
  ) {
    return { symbol: "✕", toneClass: "border-rose-300 bg-rose-50 text-rose-800" };
  }
  if (snap.headlineCode === "recovering" || snap.headlineCode === "checking") {
    return { symbol: "◔", toneClass: "border-sky-300 bg-sky-50 text-sky-800" };
  }
  if (snap.headlineCode === "telemetry_only") {
    return { symbol: "◇", toneClass: "border-slate-300 bg-slate-100 text-slate-700" };
  }
  return { symbol: "—", toneClass: "border-slate-200 bg-white text-slate-500" };
}

function severityRank(snap: GuardianSeatSignalSnapshot): number {
  if (snap.severity === "critical") return 0;
  if (snap.severity === "warning") return 1;
  if (snap.severity === "info") return 2;
  if (snap.severity === "ok") return 3;
  return 4;
}

function GuardianWorkspace({
  restoreFocusEl,
}: {
  restoreFocusEl?: React.MutableRefObject<HTMLElement | null>;
}) {
  // Read-only selector for current dashboard source (Guardian NEVER calls setSource or selectSeat!)
  const wardSource = useWardStore((s) => s.source);

  const isOpen = useGuardianStore((s) => s.isOpen);
  const activeTab = useGuardianStore((s) => s.activeTab);
  const focusedSeatId = useGuardianStore((s) => s.focusedSeatId);
  const seatFilter = useGuardianStore((s) => s.seatFilter);
  const show3DOverlay = useGuardianStore((s) => s.show3DOverlay);

  const liveSeats = useGuardianStore((s) => s.liveSeats);
  const liveSummary = useGuardianStore((s) => s.liveSummary);
  const liveTransitions = useGuardianStore((s) => s.liveTransitions);

  const demoActive = useGuardianStore((s) => s.demoActive);
  const demoPlaying = useGuardianStore((s) => s.demoPlaying);
  const demoElapsedSec = useGuardianStore((s) => s.demoElapsedSec);
  const demoStageId = useGuardianStore((s) => s.demoStageId);
  const demoSeats = useGuardianStore((s) => s.demoSeats);
  const demoTransitions = useGuardianStore((s) => s.demoTransitions);

  const selectedCameraId = useGuardianStore((s) => s.selectedCameraId);
  const cameras = useGuardianStore((s) => s.cameras);
  const screen = useGuardianStore((s) => s.screen);
  const coverage = useGuardianStore((s) => s.coverage);
  const recommendation = useGuardianStore((s) => s.recommendation);
  const previewingRecommendation = useGuardianStore((s) => s.previewingRecommendation);
  const undoCount = useGuardianStore((s) => s.undoStack.length);

  const closeInspector = useGuardianStore((s) => s.closeInspector);
  const setActiveTab = useGuardianStore((s) => s.setActiveTab);
  const setFocusedSeatId = useGuardianStore((s) => s.setFocusedSeatId);
  const setSeatFilter = useGuardianStore((s) => s.setSeatFilter);
  const setShow3DOverlay = useGuardianStore((s) => s.setShow3DOverlay);
  const recheckSeat = useGuardianStore((s) => s.recheckSeat);
  const startSignalDemo = useGuardianStore((s) => s.startSignalDemo);
  const stopSignalDemo = useGuardianStore((s) => s.stopSignalDemo);
  const setDemoPlaying = useGuardianStore((s) => s.setDemoPlaying);
  const setDemoElapsedSec = useGuardianStore((s) => s.setDemoElapsedSec);
  const jumpDemoStage = useGuardianStore((s) => s.jumpDemoStage);

  const selectCamera = useGuardianStore((s) => s.selectCamera);
  const updateCamera = useGuardianStore((s) => s.updateCamera);
  const updateScreen = useGuardianStore((s) => s.updateScreen);
  const triggerA4BlindSpotPreset = useGuardianStore((s) => s.triggerA4BlindSpotPreset);
  const moveScreenOutOfWay = useGuardianStore((s) => s.moveScreenOutOfWay);
  const runAngleOptimizer = useGuardianStore((s) => s.runAngleOptimizer);
  const setPreviewingRecommendation = useGuardianStore((s) => s.setPreviewingRecommendation);
  const applyRecommendation = useGuardianStore((s) => s.applyRecommendation);
  const dismissRecommendation = useGuardianStore((s) => s.dismissRecommendation);
  const undoPlanner = useGuardianStore((s) => s.undoPlanner);
  const resetPlanner = useGuardianStore((s) => s.resetPlanner);

  const panelRef = useRef<HTMLElement>(null);

  // Isolated demo playback timer (only runs when user explicitly plays Try signal loss)
  useEffect(() => {
    if (!isOpen || !demoActive || !demoPlaying) return;
    const id = window.setInterval(() => {
      const cur = useGuardianStore.getState();
      if (!cur.demoPlaying) return;
      const next = cur.demoElapsedSec + 0.25;
      if (next >= SIGNAL_DEMO_DURATION_SEC) {
        cur.setDemoElapsedSec(SIGNAL_DEMO_DURATION_SEC);
        cur.setDemoPlaying(false);
      } else {
        cur.setDemoElapsedSec(next);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [isOpen, demoActive, demoPlaying]);

  const handleClose = useCallback(() => {
    closeInspector();
    window.setTimeout(() => {
      restoreFocusEl?.current?.focus?.();
    }, 30);
  }, [closeInspector, restoreFocusEl]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
      }
    },
    [handleClose],
  );

  // Active signal data source: live vs isolated synthetic demo (never mixed!)
  const activeSeatsMap = demoActive ? demoSeats : liveSeats;
  const activeTransitions = demoActive ? demoTransitions : liveTransitions;
  const focusedSnap = activeSeatsMap[focusedSeatId] ?? activeSeatsMap.A4;

  const filteredSeatIds = useMemo(() => {
    const ids = [...GUARDIAN_SEAT_IDS];
    ids.sort((a, b) => {
      const sa = activeSeatsMap[a];
      const sb = activeSeatsMap[b];
      if (!sa || !sb) return 0;
      const diff = severityRank(sa) - severityRank(sb);
      return diff !== 0 ? diff : a.localeCompare(b);
    });
    return ids.filter((id) => {
      const s = activeSeatsMap[id];
      if (!s) return false;
      if (seatFilter === "issues") return s.severity === "critical" || s.severity === "warning";
      if (seatFilter === "assigned") return s.isAssignedFeed;
      return true;
    });
  }, [activeSeatsMap, seatFilter]);

  // Active planner view (current vs candidate preview)
  const shownCameras =
    previewingRecommendation && recommendation?.found
      ? recommendation.candidateCameras
      : cameras;
  const shownCoverage =
    previewingRecommendation && recommendation?.found
      ? recommendation.candidateEvaluation
      : coverage;
  const selectedCam =
    shownCameras.find((c) => c.id === selectedCameraId) ?? shownCameras[0];
  const focusedPlannerSummary = shownCoverage.seats[focusedSeatId];
  const focusedCamRay = selectedCam
    ? shownCoverage.byCamera[selectedCam.id]?.[focusedSeatId]
    : undefined;

  if (!isOpen) return null;

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      data-guardian-workspace="open"
      aria-label="Guardian Vision — Signal Health and Virtual Coverage Planner"
      onKeyDown={handleKeyDown}
      className="panel scroll-mt-16 space-y-3 border-teal-300 bg-white p-3.5 shadow-md focus:outline-none sm:p-4"
    >
      {/* Top Header Bar: Explicit Subviews + Honest Denominator Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-white">
              <ShieldCheck className="h-3 w-3" />
              GUARDIAN VISION
            </span>
            <h2 className="font-display text-sm font-bold text-slate-900">
              {activeTab === "signal"
                ? "Signal Health · Observed Evidence"
                : "Virtual Coverage · Estimated from Room Geometry"}
            </h2>
            {activeTab === "planner" && (
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase tracking-wider text-white">
                SIMULATION
              </span>
            )}
            {activeTab === "signal" && demoActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 font-mono text-[10px] font-bold text-violet-800">
                <Sparkles className="h-2.5 w-2.5" />
                SYNTHETIC EXAMPLE
              </span>
            )}
          </div>

          {/* Honest denominator line — strictly separates verified live vs unassigned vs virtual planner */}
          <p className="text-[11px] text-slate-600">
            {activeTab === "signal" ? (
              demoActive ? (
                <span>
                  Synthetic signal-loss walkthrough on <strong>Seat A4</strong> (isolated from live ward counts, alerts, and history).
                </span>
              ) : (
                <span>
                  <strong className="font-mono text-slate-900">
                    {liveSummary.verifiedLiveTracking} of {liveSummary.verifiedLiveAssigned}
                  </strong>{" "}
                  verified live feeds tracking ·{" "}
                  <strong className="font-mono text-slate-900">{liveSummary.assignedCount}</strong> assigned ·{" "}
                  <strong className="font-mono text-slate-900">{liveSummary.unassignedCount}</strong> unassigned
                  {liveSummary.playbackCount > 0 ? ` · ${liveSummary.playbackCount} playback (excluded from live)` : ""}
                  {liveSummary.telemetryOnlyCount > 0 ? ` · ${liveSummary.telemetryOnlyCount} telemetry-only` : ""}
                </span>
              )
            ) : (
              <span>
                {shownCoverage.activeCameraCount === 0 ? (
                  <strong className="text-amber-700">No active virtual cameras</strong>
                ) : (
                  <>
                    <strong className="font-mono text-teal-800">
                      {shownCoverage.clearSeatCount} / {shownCoverage.totalSeats}
                    </strong>{" "}
                    unique seats clear ·{" "}
                    <strong className="font-mono text-slate-900">{shownCoverage.redundantSeatCount}</strong> redundant (2+ cams) ·{" "}
                    <strong className="font-mono text-amber-700">{shownCoverage.partialSeatCount}</strong> partial ·{" "}
                    <strong className="font-mono text-rose-700">{shownCoverage.blockedSeatCount}</strong> blocked
                  </>
                )}
              </span>
            )}
          </p>
        </div>

        {/* Subview Switcher + Close */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Guardian Vision subviews"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "signal"}
              onClick={() => setActiveTab("signal")}
              className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                activeTab === "signal"
                  ? "bg-white text-teal-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Signal health
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "planner"}
              onClick={() => setActiveTab("planner")}
              className={`min-h-[32px] rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                activeTab === "planner"
                  ? "bg-white text-sky-800 shadow-2xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Coverage planner
            </button>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Guardian Vision panel"
            className="btn-ghost !min-h-[34px] !px-2.5 !py-1 !text-xs"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>
      </div>

      {/* ================================================================== */}
      {/* SUBVIEW 1: REAL SIGNAL HEALTH MONITOR (+ ISOLATED TRY SIGNAL LOSS) */}
      {/* ================================================================== */}
      {activeTab === "signal" && (
        <div className="space-y-3">
          {/* Toolbar: Issue-First Filter + Try Signal Loss Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Filter:
              </span>
              {(
                [
                  ["all", "All seats (8)"],
                  ["issues", "Issues first"],
                  ["assigned", "Assigned feeds"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSeatFilter(key)}
                  className={`rounded-lg border px-2.5 py-1 font-semibold transition-colors ${
                    seatFilter === key
                      ? "border-teal-500 bg-teal-50 text-teal-900"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {!demoActive ? (
                <button
                  type="button"
                  onClick={() => startSignalDemo(8.5)}
                  className="btn-ghost !min-h-[34px] !border-violet-200 !bg-violet-50 !px-3 !py-1 !text-[11px] !text-violet-800 hover:!bg-violet-100"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                  Try signal loss
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopSignalDemo}
                  className="btn-ghost !min-h-[34px] !border-slate-300 !bg-slate-100 !px-3 !py-1 !text-[11px] font-bold !text-slate-800"
                >
                  Exit synthetic example
                </button>
              )}
              <button
                type="button"
                onClick={() => triggerA4BlindSpotPreset()}
                className="btn-ghost !min-h-[34px] !border-sky-200 !bg-sky-50 !px-3 !py-1 !text-[11px] !text-sky-800 hover:!bg-sky-100"
              >
                <Compass className="h-3.5 w-3.5 text-sky-600" />
                Try A4 blind spot (3D/2D)
              </button>
            </div>
          </div>

          {/* Isolated Synthetic "Try Signal Loss" Stage Controller */}
          {demoActive && (
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded bg-violet-700 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-white">
                    SYNTHETIC EXAMPLE
                  </span>
                  <span className="font-semibold text-violet-950">
                    Real reducer walkthrough · {demoElapsedSec.toFixed(1)}s / {SIGNAL_DEMO_DURATION_SEC}s
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDemoPlaying(!demoPlaying)}
                    className="btn-primary !min-h-[32px] !px-2.5 !py-1 !text-[11px]"
                  >
                    {demoPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                    {demoPlaying ? "Pause" : "Play"}
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpDemoStage(0.5)}
                    className="btn-ghost !min-h-[32px] !px-2.5 !py-1 !text-[11px]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restart
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SIGNAL_DEMO_STAGES.map((st) => {
                  const active = demoStageId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => jumpDemoStage(st.targetSec)}
                      className={`rounded-lg border px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                        active
                          ? "border-violet-600 bg-violet-600 text-white"
                          : "border-violet-200 bg-white text-violet-900 hover:bg-violet-100"
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main 2-Column Signal Health Workspace */}
          <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(310px,1.1fr)]">
            {/* Left: 8-Seat Room Signal Grid + Legend */}
            <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div>
                <div className="mb-2 flex items-center justify-between text-[10.5px] font-mono font-bold uppercase tracking-wider text-slate-500">
                  <span>Zone A (A1–A4) · Zone B (B1–B4)</span>
                  <span>Click seat to inspect</span>
                </div>
                {filteredSeatIds.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-xs text-slate-500">
                    No seats match this filter right now.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {filteredSeatIds.map((id) => {
                      const snap = activeSeatsMap[id];
                      const sym = seatSymbol(snap);
                      const focused = id === focusedSeatId;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setFocusedSeatId(id)}
                          className={`flex flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors ${
                            focused
                              ? "border-sky-500 bg-sky-50/80 ring-1 ring-sky-200"
                              : "border-slate-200 bg-white hover:border-slate-300"
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="font-display text-xs font-bold text-slate-900">
                              {id}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold ${sym.toneClass}`}
                            >
                              {sym.symbol}
                            </span>
                          </div>
                          <div className="mt-1.5 truncate text-[10.5px] font-semibold text-slate-700">
                            {snap.headlineLabel}
                          </div>
                          <div className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500">
                            {snap.sourceLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 30-Second Signal Strip for Focused Seat */}
              {focusedSnap && (
                <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-[10.5px]">
                    <span className="font-mono font-bold uppercase tracking-wider text-slate-600">
                      Last 30 s signal strip · Seat {focusedSnap.seatId}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      500 ms intervals (oldest → now)
                    </span>
                  </div>
                  <div
                    role="img"
                    aria-label={`30-second signal history strip for Seat ${focusedSnap.seatId}`}
                    className="grid grid-cols-[repeat(60,minmax(0,1fr))] gap-[1.5px]"
                  >
                    {focusedSnap.strip.map((cell, idx) => (
                      <span
                        key={idx}
                        title={`Interval ${idx + 1}: ${cell.state}`}
                        className={`h-4 rounded-[1.5px] ${stripCellColor(cell.state)}`}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2.5 font-mono text-[9.5px] text-slate-600">
                    <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-xs bg-teal-500" />Tracking</span>
                    <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-xs bg-amber-400" />Limited</span>
                    <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-xs bg-rose-500" />Lost/Stalled</span>
                    <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-xs bg-yellow-400" />Low light</span>
                    <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-xs border border-slate-300 bg-slate-100" />Unobserved</span>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Focused Seat Evidence Detail Card (Matches Section 1 Layout) */}
            {focusedSnap && (
              <div
                data-guardian-seat-detail={focusedSnap.seatId}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Seat {focusedSnap.seatId} · {focusedSnap.headlineLabel}
                        </h3>
                        {focusedSnap.issueDurationMs >= 1000 && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                            {formatDurationSec(focusedSnap.issueDurationMs)}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[10.5px] text-slate-500">
                        Source: <strong className="text-slate-700">{focusedSnap.sourceLabel}</strong>
                      </div>
                    </div>

                    {focusedSnap.lowLightActive && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                        <SunDim className="h-3 w-3" />
                        Low light ({formatDurationSec(focusedSnap.lowLightDurationMs)})
                      </span>
                    )}
                  </div>

                  {/* Concise Section 1 Explanation + Next Check */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700">
                    <p className="font-medium text-slate-900">{focusedSnap.explanation}</p>
                    <p className="mt-1 text-[11px] text-slate-600">{focusedSnap.nextCheck}</p>
                  </div>

                  {focusedSnap.sourceNotice && (
                    <div className="flex items-start gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-[10.5px] text-sky-900">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
                      <span>{focusedSnap.sourceNotice}</span>
                    </div>
                  )}

                  {/* Structured Signal Breakdown Table */}
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white px-3 text-xs">
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-600">Frame delivery</span>
                      <span
                        className={`font-mono font-bold ${
                          focusedSnap.frameStatus === "updating" || focusedSnap.frameStatus === "playback_updating"
                            ? "text-teal-700"
                            : focusedSnap.frameStatus === "stalled" || focusedSnap.frameStatus === "ended"
                              ? "text-rose-700"
                              : "text-slate-700"
                        }`}
                      >
                        {focusedSnap.frameStatusLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-600">Face</span>
                      <span
                        className={`font-mono font-bold ${
                          focusedSnap.faceStatus === "available"
                            ? "text-teal-700"
                            : focusedSnap.faceStatus === "missing" || focusedSnap.faceStatus === "failed"
                              ? "text-rose-700"
                              : "text-amber-700"
                        }`}
                      >
                        {focusedSnap.faceStatus === "missing"
                          ? `Missing ${formatDurationSec(focusedSnap.faceMissingMs)}`
                          : focusedSnap.faceStatus === "available"
                            ? "Available"
                            : focusedSnap.faceStatus === "unsupported"
                              ? "—"
                              : focusedSnap.faceStatus}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-600">Shoulders (11 &amp; 12)</span>
                      <span
                        className={`font-mono font-bold ${
                          focusedSnap.shoulderStatus === "available"
                            ? "text-teal-700"
                            : focusedSnap.shoulderStatus === "missing" || focusedSnap.shoulderStatus === "failed"
                              ? "text-rose-700"
                              : "text-amber-700"
                        }`}
                      >
                        {focusedSnap.shoulderStatus === "missing"
                          ? `Missing ${formatDurationSec(focusedSnap.shouldersMissingMs)}`
                          : focusedSnap.shoulderStatus === "available"
                            ? "Available"
                            : focusedSnap.shoulderStatus === "unsupported"
                              ? "—"
                              : focusedSnap.shoulderStatus}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-600">Ambient lighting</span>
                      <span
                        className={`font-mono font-bold ${
                          focusedSnap.lightingStatus === "low_light"
                            ? "text-amber-800"
                            : focusedSnap.lightingStatus === "normal"
                              ? "text-teal-700"
                              : "text-slate-500"
                        }`}
                      >
                        {focusedSnap.lightingStatus === "low_light"
                          ? `Low light (${focusedSnap.lastLuminancePct ?? "<30"}%)`
                          : focusedSnap.lightingStatus === "normal"
                            ? `Normal (${focusedSnap.lastLuminancePct}%)`
                            : "Lighting unknown"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <span className="text-slate-600">Last reliable view</span>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {formatAgeSec(focusedSnap.updatedAtMs, focusedSnap.lastReliableAtMs)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <div>
                        <div className="text-slate-600">Tracking availability (10 s)</div>
                        {focusedSnap.availability.lightingUnknown && focusedSnap.isAssignedFeed && (
                          <div className="text-[10px] text-slate-400">Lighting unknown in current window</div>
                        )}
                      </div>
                      <span className="font-mono font-bold tabular-nums text-slate-900">
                        {focusedSnap.availability.state === "ready"
                          ? `${focusedSnap.availability.pct}% (${focusedSnap.availability.usable} of ${focusedSnap.availability.eligible})`
                          : focusedSnap.availability.state === "collecting"
                            ? `Collecting (${focusedSnap.availability.eligible}/4)`
                            : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Action Row: [Inspect signal] [Recheck] — never touches clinical state */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab("planner")}
                      className="btn-ghost !min-h-[36px] !px-3 !py-1.5 !text-xs"
                    >
                      <Eye className="h-3.5 w-3.5 text-sky-600" />
                      Inspect geometry
                    </button>
                    <button
                      type="button"
                      disabled={demoActive || !focusedSnap.isAssignedFeed}
                      onClick={() => recheckSeat(focusedSnap.seatId)}
                      className="btn-primary !min-h-[36px] !px-3 !py-1.5 !text-xs disabled:opacity-50"
                      title="Wait for fresh detector evidence and report verified result or timeout"
                    >
                      <RefreshCcw className={`h-3.5 w-3.5 ${focusedSnap.recheck.status === "checking" ? "animate-spin" : ""}`} />
                      {focusedSnap.recheck.status === "checking" ? "Rechecking…" : "Recheck"}
                    </button>
                  </div>
                  {focusedSnap.recheck.message && (
                    <div
                      aria-live="polite"
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                        focusedSnap.recheck.status === "verified"
                          ? "border-teal-200 bg-teal-50 text-teal-800"
                          : focusedSnap.recheck.status === "checking"
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      {focusedSnap.recheck.message}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Compact Recent Changes Transition Log */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/75 p-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-mono font-bold uppercase tracking-wider text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <History className="h-3 w-3 text-teal-600" />
                Recent changes ({activeTransitions.length} / 50 max)
              </span>
              <span>Session memory only</span>
            </div>
            {activeTransitions.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                No signal transitions recorded yet in this session.
              </p>
            ) : (
              <ul className="max-h-28 space-y-1 overflow-y-auto pr-1 font-mono text-[10.5px]">
                {activeTransitions.slice(0, 12).map((tr) => (
                  <li
                    key={tr.id}
                    className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-700"
                  >
                    <span suppressHydrationWarning className="text-slate-400">
                      {new Date(tr.wallMs).toLocaleTimeString("en-GB")}
                    </span>
                    <span className="font-bold text-slate-900">{tr.seatId}</span>
                    <span className={tr.isRecovery ? "font-semibold text-teal-700" : "text-slate-700"}>
                      {tr.summary}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUBVIEW 2: VIRTUAL COVERAGE PLANNER (SHARED 2D SVG + 3D OVERLAY)   */}
      {/* ================================================================== */}
      {activeTab === "planner" && (
        <div className="space-y-3">
          {/* Action Strip: Try A4 Blind Spot + Find Better Angle + 3D Layer Toggle + Undo/Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={triggerA4BlindSpotPreset}
                className="btn-primary !min-h-[36px] !px-3 !py-1.5 !text-xs"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Try A4 blind spot
              </button>
              <button
                type="button"
                onClick={moveScreenOutOfWay}
                className="btn-ghost !min-h-[36px] !px-2.5 !py-1.5 !text-xs"
              >
                Move screen clear
              </button>
              <button
                type="button"
                onClick={runAngleOptimizer}
                className="btn-ghost !min-h-[36px] !border-sky-300 !bg-sky-50 !px-3 !py-1.5 !text-xs font-bold !text-sky-800 hover:!bg-sky-100"
              >
                <Compass className="h-3.5 w-3.5 text-sky-600" />
                Find a better angle
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShow3DOverlay(!show3DOverlay)}
                aria-pressed={show3DOverlay}
                className={`btn-ghost !min-h-[34px] !px-2.5 !py-1 !text-[11px] ${
                  show3DOverlay ? "!border-teal-400 !bg-teal-50 !text-teal-900" : ""
                }`}
                title="Toggle virtual frustum, sightlines, and movable screen inside the 3D Scene tab"
              >
                <Layers className="h-3.5 w-3.5" />
                3D Layer {show3DOverlay ? "On" : "Off"}
              </button>
              <button
                type="button"
                disabled={undoCount === 0}
                onClick={undoPlanner}
                className="btn-ghost !min-h-[34px] !px-2.5 !py-1 !text-[11px] disabled:opacity-45"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                onClick={resetPlanner}
                className="btn-ghost !min-h-[34px] !px-2.5 !py-1 !text-[11px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Deliberate instruction for entering 3D Scene (Guardian NEVER secretly calls setSource!) */}
          {wardSource !== "scene3d" && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11.5px] text-sky-900">
              <div className="flex items-center gap-2">
                <Box className="h-4 w-4 shrink-0 text-sky-600" />
                <span>
                  2D top-down planner is active while your current monitor stays uninterrupted. To inspect the matching 3D frustum and blocked sightlines inside the hospital twin, select <strong>3D Scene</strong> in the Waiting Room Monitor above.
                </span>
              </div>
            </div>
          )}

          {/* Recommendation Preview / Apply Banner */}
          {recommendation && (
            <div
              data-guardian-recommendation="visible"
              className={`rounded-xl border p-3 text-xs ${
                recommendation.found
                  ? "border-sky-300 bg-sky-50/90"
                  : "border-amber-300 bg-amber-50/80"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    {recommendation.found ? (
                      <CheckCircle2 className="h-4 w-4 text-sky-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-amber-600" />
                    )}
                    <span>
                      {recommendation.found
                        ? `Suggested virtual angle (${recommendation.cameraId})`
                        : "No angle rotation can clear this obstruction"}
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-700">{recommendation.summary}</p>
                  {recommendation.found && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5 font-mono text-[10.5px]">
                      <span>
                        Clear seats: <b>{recommendation.beforeClearCount}/8 → {recommendation.afterClearCount}/8</b>
                      </span>
                      {recommendation.gainedSeatIds.length > 0 && (
                        <span className="rounded bg-teal-100 px-1.5 py-0.5 font-bold text-teal-800">
                          + Gained: {recommendation.gainedSeatIds.join(", ")}
                        </span>
                      )}
                      {recommendation.lostSeatIds.length > 0 ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900">
                          − Trade-off lost: {recommendation.lostSeatIds.join(", ")}
                        </span>
                      ) : (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                          Zero seats lost
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {recommendation.found && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreviewingRecommendation(!previewingRecommendation)}
                        aria-pressed={previewingRecommendation}
                        className={`btn-ghost !min-h-[34px] !px-2.5 !py-1 !text-[11px] ${
                          previewingRecommendation ? "!border-sky-500 !bg-white !text-sky-800" : ""
                        }`}
                      >
                        {previewingRecommendation ? "Showing preview" : "Preview"}
                      </button>
                      <button
                        type="button"
                        onClick={applyRecommendation}
                        className="btn-primary !min-h-[34px] !px-3 !py-1 !text-[11px]"
                      >
                        Apply to simulation
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={dismissRecommendation}
                    className="btn-ghost !min-h-[34px] !px-2 !py-1 !text-[11px]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Main 2-Column Planner: Shared 2D SVG Plan (Left) + Camera & Privacy Screen Controls (Right) */}
          <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(300px,1fr)]">
            <GuardianPlan2D
              cameras={shownCameras}
              screen={screen}
              coverage={shownCoverage}
              selectedCameraId={selectedCameraId}
              focusedSeatId={focusedSeatId}
              isPreview={Boolean(previewingRecommendation && recommendation?.found)}
              onSelectCamera={selectCamera}
              onSelectSeat={setFocusedSeatId}
            />

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/75 p-3">
              {/* Virtual Camera Selector & Pan/Tilt Controls */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                    <SlidersHorizontal className="h-3 w-3 text-sky-600" />
                    Virtual Ceiling Domes
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">Uncalibrated twin</span>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {cameras.map((cam) => {
                    const sel = cam.id === selectedCameraId;
                    return (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => selectCamera(cam.id)}
                        className={`min-h-[34px] rounded-lg border px-2 py-1 font-mono text-[11px] font-bold transition-colors ${
                          sel
                            ? "border-sky-600 bg-sky-600 text-white"
                            : cam.enabled
                              ? "border-slate-200 bg-slate-50 text-slate-800 hover:border-sky-300"
                              : "border-dashed border-slate-300 bg-slate-100 text-slate-400"
                        }`}
                      >
                        {cam.id}
                      </button>
                    );
                  })}
                </div>

                {selectedCam && (
                  <div className="space-y-2 border-t border-slate-100 pt-2 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">
                        {selectedCam.label} <span className="text-slate-400">({selectedCam.zoneHint})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCamera(selectedCam.id, { enabled: !selectedCam.enabled })}
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                          selectedCam.enabled
                            ? "border-teal-300 bg-teal-50 text-teal-800"
                            : "border-slate-300 bg-slate-100 text-slate-600"
                        }`}
                      >
                        {selectedCam.enabled ? "Enabled" : "Disabled"}
                      </button>
                    </div>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10.5px]">
                        <span className="text-slate-600">Pan (Yaw)</span>
                        <span className="font-bold text-slate-900">{selectedCam.yawDeg}°</span>
                      </div>
                      <input
                        type="range"
                        aria-label={`${selectedCam.id} pan yaw angle`}
                        min={-180}
                        max={180}
                        step={2}
                        value={selectedCam.yawDeg}
                        disabled={!selectedCam.enabled}
                        onChange={(e) =>
                          updateCamera(selectedCam.id, { yawDeg: Number(e.target.value) })
                        }
                        className="h-2 w-full cursor-pointer accent-sky-600 disabled:opacity-40"
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex items-center justify-between font-mono text-[10.5px]">
                        <span className="text-slate-600">Tilt (Pitch)</span>
                        <span className="font-bold text-slate-900">{selectedCam.pitchDeg}°</span>
                      </div>
                      <input
                        type="range"
                        aria-label={`${selectedCam.id} tilt pitch angle`}
                        min={-72}
                        max={-16}
                        step={2}
                        value={selectedCam.pitchDeg}
                        disabled={!selectedCam.enabled}
                        onChange={(e) =>
                          updateCamera(selectedCam.id, { pitchDeg: Number(e.target.value) })
                        }
                        className="h-2 w-full cursor-pointer accent-sky-600 disabled:opacity-40"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Movable Privacy Screen Controls */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                    Movable Privacy Screen
                  </span>
                  <button
                    type="button"
                    onClick={() => updateScreen({ enabled: !screen.enabled })}
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                      screen.enabled
                        ? "border-slate-800 bg-slate-800 text-white"
                        : "border-slate-300 bg-slate-100 text-slate-500"
                    }`}
                  >
                    {screen.enabled ? "In room" : "Removed"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-0.5">
                    <div className="flex justify-between font-mono text-[10px] text-slate-600">
                      <span>X pos</span>
                      <span className="font-bold text-slate-900">{screen.x.toFixed(2)}m</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Privacy screen X position"
                      min={-5.4}
                      max={5.4}
                      step={0.1}
                      value={screen.x}
                      disabled={!screen.enabled}
                      onChange={(e) => updateScreen({ x: Number(e.target.value) })}
                      className="h-2 w-full cursor-pointer accent-slate-700"
                    />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between font-mono text-[10px] text-slate-600">
                      <span>Z pos</span>
                      <span className="font-bold text-slate-900">{screen.z.toFixed(2)}m</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Privacy screen Z position"
                      min={-3.5}
                      max={4.2}
                      step={0.1}
                      value={screen.z}
                      disabled={!screen.enabled}
                      onChange={(e) => updateScreen({ z: Number(e.target.value) })}
                      className="h-2 w-full cursor-pointer accent-slate-700"
                    />
                  </label>
                </div>

                <label className="block space-y-0.5">
                  <div className="flex justify-between font-mono text-[10px] text-slate-600">
                    <span>Rotation</span>
                    <span className="font-bold text-slate-900">{screen.yawDeg}°</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Privacy screen rotation angle"
                    min={-90}
                    max={90}
                    step={4}
                    value={screen.yawDeg}
                    disabled={!screen.enabled}
                    onChange={(e) => updateScreen({ yawDeg: Number(e.target.value) })}
                    className="h-2 w-full cursor-pointer accent-slate-700"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={triggerA4BlindSpotPreset}
                    className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                  >
                    Block A4
                  </button>
                  <button
                    type="button"
                    onClick={moveScreenOutOfWay}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Park SW corner
                  </button>
                  <button
                    type="button"
                    onClick={() => updateScreen({ enabled: true, x: 5.1, z: 4.1, yawDeg: 0 })}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Park SE (irrelevant)
                  </button>
                </div>
              </div>

              {/* Focused Seat Per-Anchor Ray Readout */}
              {focusedPlannerSummary && (
                <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-slate-900">
                      Seat {focusedSeatId} · {focusedPlannerSummary.classification.replace("_", " ").toUpperCase()}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      Clear by: {focusedPlannerSummary.clearCameraIds.join(", ") || "None"}
                    </span>
                  </div>
                  {focusedCamRay && (
                    <div className="mt-1.5 space-y-0.5 text-[10.5px] text-slate-600">
                      <div>
                        <strong className="text-slate-800">{focusedCamRay.cameraId}:</strong> {focusedCamRay.reasonText}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500">
                        Head: {focusedCamRay.head.visible ? "visible" : focusedCamRay.head.blockedByLabel ?? focusedCamRay.head.reason} · Chest: {focusedCamRay.chest.visible ? "visible" : focusedCamRay.chest.blockedByLabel ?? focusedCamRay.chest.reason}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] text-slate-500">
                Planner changes stay strictly in local simulation — never commands physical hardware or alters clinical alerts.
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default memo(GuardianWorkspace);
