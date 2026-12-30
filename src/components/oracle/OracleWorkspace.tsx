"use client";

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Columns2,
  Eye,
  FastForward,
  History,
  Info,
  Pause,
  Play,
  RefreshCcw,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  Unplug,
  X,
} from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { isAlertStatus } from "@/lib/status";
import { isRewindEnabled } from "@/lib/rewind/config";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { ORACLE_SEAT_IDS } from "@/lib/oracle/config";
import { formatTimeHM, formatTimeHMS } from "@/lib/oracle/engine";
import {
  A3_STORY_CHAPTERS,
  ORACLE_EXAMPLE_DURATION_SEC,
  ORACLE_EXAMPLE_PLAYBACK_RATE_SIM_SEC_PER_REAL_SEC,
  getA3SyntheticSnapshot,
  getB1SyntheticSnapshot,
} from "@/lib/oracle/fixtures";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import type {
  OracleEvidenceLink,
  OracleMetricComparison,
  OracleRangeMinutes,
  OracleSeatOverviewState,
  OracleSeatSnapshot,
} from "@/lib/oracle/types";
import OracleCharts from "./OracleCharts";

function overviewBadge(state: OracleSeatOverviewState): { label: string; cls: string } {
  switch (state) {
    case "comparison_available":
      return { label: "Comparison available", cls: "border-indigo-200 bg-indigo-50 text-indigo-800" };
    case "collecting":
      return { label: "Collecting", cls: "border-sky-200 bg-sky-50 text-sky-800" };
    case "signal_interrupted":
      return { label: "Signal interrupted", cls: "border-slate-300 bg-slate-100 text-slate-700" };
    case "paused":
      return { label: "Paused", cls: "border-slate-200 bg-slate-100 text-slate-600" };
    case "telemetry_only":
      return { label: "Telemetry only", cls: "border-slate-200 bg-slate-100 text-slate-600" };
    case "simulation_only":
      return { label: "Ward sim", cls: "border-slate-200 bg-slate-50 text-slate-600" };
    default:
      return { label: "Unassigned", cls: "border-slate-200 bg-white text-slate-500" };
  }
}

function MiniSparkline({ values }: { values: (number | null)[] }) {
  if (!values.length || values.every((v) => v === null)) {
    return (
      <svg viewBox="0 0 60 16" className="h-4 w-14 text-slate-300" aria-hidden="true">
        <line x1="2" y1="8" x2="58" y2="8" stroke="currentColor" strokeDasharray="2 3" strokeWidth="1" />
      </svg>
    );
  }
  const segs: string[] = [];
  let cur: string[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null) {
      if (cur.length) {
        segs.push(cur.join(" "));
        cur = [];
      }
      continue;
    }
    const x = 2 + (i / Math.max(1, values.length - 1)) * 56;
    const y = 14 - (Math.max(0, Math.min(60, v)) / 60) * 12;
    cur.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  if (cur.length) segs.push(cur.join(" "));

  return (
    <svg viewBox="0 0 60 16" className="h-4 w-14" aria-hidden="true">
      {segs.map((pts, i) => (
        <polyline
          key={i}
          points={pts}
          fill="none"
          stroke="#4F46E5"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function formatComparisonCell(comp: OracleMetricComparison, which: "ref" | "latest" | "delta"): string {
  if (which === "ref") {
    if (!comp.reference) return "Building…";
    return comp.metric === "eyes"
      ? `${comp.reference.value.toFixed(1)} s`
      : comp.metric === "roll"
        ? `${Math.round(comp.reference.value)}°`
        : `${Math.round(comp.reference.value)} pts`;
  }
  if (which === "latest") {
    if (comp.status === "insufficient_evidence" && comp.latestWindow) {
      return `Unavailable (${comp.latestWindow.validSeconds}/60 s)`;
    }
    if (comp.status === "building_reference" || comp.status === "collecting_comparison") {
      return "Collecting…";
    }
    if (comp.status === "unavailable_expired" || !comp.latestWindow || comp.latestWindow.value === null) {
      return "Unavailable";
    }
    return comp.metric === "eyes"
      ? `${comp.latestWindow.value.toFixed(1)} s`
      : comp.metric === "roll"
        ? `${Math.round(comp.latestWindow.value)}°`
        : `${Math.round(comp.latestWindow.value)} pts`;
  }
  if (comp.status !== "ready" || comp.delta === null) return "—";
  const sign = comp.delta > 0 ? "+" : "";
  if (comp.usedProportionComparison) return `${sign}${comp.delta.toFixed(1)} pp`;
  if (comp.metric === "eyes") return `${sign}${comp.delta.toFixed(1)} s`;
  if (comp.metric === "roll") return `${sign}${Math.round(comp.delta)}°`;
  return `${sign}${Math.round(comp.delta)} pts`;
}

function MetricComparisonTable({ snapshot }: { snapshot: OracleSeatSnapshot }) {
  const rows = [snapshot.comparisons.facial, snapshot.comparisons.roll, snapshot.comparisons.eyes];
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-[11px] tabular-nums">
        <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[9.5px] uppercase text-slate-500">
          <tr>
            <th className="px-2.5 py-1.5">Signal</th>
            <th className="px-2.5 py-1.5">First minute (ref)</th>
            <th className="px-2.5 py-1.5">Latest minute</th>
            <th className="px-2.5 py-1.5">Change</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((comp) => (
            <tr key={comp.metric}>
              <td className="px-2.5 py-1.5 font-semibold text-slate-800">
                <div>{comp.label}</div>
                {comp.sustainedDirection === "rising_3m" && (
                  <span className="font-mono text-[9px] font-bold text-indigo-700">
                    Rising across 3 min
                  </span>
                )}
                {comp.sustainedDirection === "falling_3m" && (
                  <span className="font-mono text-[9px] font-bold text-sky-700">
                    Falling across 3 min
                  </span>
                )}
              </td>
              <td className="px-2.5 py-1.5 font-mono text-slate-700">
                {formatComparisonCell(comp, "ref")}
                {comp.reference && (
                  <div className="text-[9px] text-slate-400">
                    {comp.reference.validSeconds}/60 s
                  </div>
                )}
              </td>
              <td className="px-2.5 py-1.5 font-mono text-slate-800">
                <span className={comp.status === "insufficient_evidence" ? "font-semibold text-slate-500" : ""}>
                  {formatComparisonCell(comp, "latest")}
                </span>
                {comp.latestWindow && comp.status === "ready" && (
                  <div className="text-[9px] text-slate-400">
                    {comp.latestWindow.validSeconds}/60 s
                  </div>
                )}
              </td>
              <td className="px-2.5 py-1.5 font-mono font-bold text-indigo-700">
                {formatComparisonCell(comp, "delta")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OracleWorkspace({
  restoreFocusEl,
}: {
  restoreFocusEl?: React.MutableRefObject<HTMLElement | null>;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const [scrubSec, setScrubSec] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Read-only ward alert count (Oracle NEVER mutates ward state!)
  const liveAlertCount = useWardStore(
    (s) => s.seats.filter((seat) => isAlertStatus(seat.status)).length,
  );
  // Optional read-only Rewind compatibility (works identically when Rewind is absent/off)
  const rewindAvailable = isRewindEnabled();
  const rewindIncidents = useRewindStore((s) => (rewindAvailable ? s.incidents : []));

  const isOpen = useOracleStore((s) => s.isOpen);
  const mode = useOracleStore((s) => s.mode);
  const inspectedSeatId = useOracleStore((s) => s.inspectedSeatId);
  const rangeMinutes = useOracleStore((s) => s.rangeMinutes);
  const liveCursorMs = useOracleStore((s) => s.liveCursorMs);
  const focusedEvidence = useOracleStore((s) => s.focusedEvidence);
  const showEvidenceDrawer = useOracleStore((s) => s.showEvidenceDrawer);

  const exampleCursorSec = useOracleStore((s) => s.exampleCursorSec);
  const examplePlaying = useOracleStore((s) => s.examplePlaying);
  const exampleCompareB1 = useOracleStore((s) => s.exampleCompareB1);
  const exampleGapActive = useOracleStore((s) => s.exampleGapActive);
  const liveSnapshots = useOracleStore((s) => s.liveSnapshots);

  const closeOracle = useOracleStore((s) => s.closeOracle);
  const setInspectedSeat = useOracleStore((s) => s.setInspectedSeat);
  const setRangeMinutes = useOracleStore((s) => s.setRangeMinutes);
  const setLiveCursorMs = useOracleStore((s) => s.setLiveCursorMs);
  const jumpToLatest = useOracleStore((s) => s.jumpToLatest);
  const setFocusedEvidence = useOracleStore((s) => s.setFocusedEvidence);
  const setShowEvidenceDrawer = useOracleStore((s) => s.setShowEvidenceDrawer);

  const enterA3Example = useOracleStore((s) => s.enterA3Example);
  const exitExample = useOracleStore((s) => s.exitExample);
  const setExampleCursorSec = useOracleStore((s) => s.setExampleCursorSec);
  const setExamplePlaying = useOracleStore((s) => s.setExamplePlaying);
  const restartExampleStory = useOracleStore((s) => s.restartExampleStory);
  const setExampleCompareB1 = useOracleStore((s) => s.setExampleCompareB1);
  const toggleExampleGap = useOracleStore((s) => s.toggleExampleGap);
  const startNewLocalObservation = useOracleStore((s) => s.startNewLocalObservation);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Synthetic 10-minute story playback timer: 20 simulated seconds per real second (10m in 30s).
  // Automatically releases timer when paused, closed, or reduced-motion prefers manual stepping.
  useEffect(() => {
    if (!isOpen || mode !== "example" || !examplePlaying) return;
    const tickMs = 200; // 5 Hz smooth playhead progression (+4 sim seconds per 200ms = 20 sim s / real s)
    const stepSec = (ORACLE_EXAMPLE_PLAYBACK_RATE_SIM_SEC_PER_REAL_SEC * tickMs) / 1000;
    const id = window.setInterval(() => {
      const cur = useOracleStore.getState();
      if (!cur.examplePlaying || cur.mode !== "example") return;
      const next = cur.exampleCursorSec + stepSec;
      if (next >= ORACLE_EXAMPLE_DURATION_SEC) {
        cur.setExampleCursorSec(ORACLE_EXAMPLE_DURATION_SEC);
        cur.setExamplePlaying(false);
      } else {
        cur.setExampleCursorSec(next);
      }
    }, tickMs);
    return () => window.clearInterval(id);
  }, [isOpen, mode, examplePlaying]);

  const handleClose = useCallback(() => {
    closeOracle();
    window.setTimeout(() => {
      restoreFocusEl?.current?.focus?.();
    }, 30);
  }, [closeOracle, restoreFocusEl]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (showEvidenceDrawer) {
          setShowEvidenceDrawer(false);
          setFocusedEvidence(null);
        } else {
          handleClose();
        }
      }
    },
    [handleClose, showEvidenceDrawer, setShowEvidenceDrawer, setFocusedEvidence],
  );

  // Compute active snapshots cleanly (synthetic fixtures NEVER mix with live snapshots!)
  const a3ExampleSnap = useMemo(
    () =>
      mode === "example"
        ? getA3SyntheticSnapshot({
            simulateGap: exampleGapActive,
            cursorSec: exampleCursorSec,
            rangeMinutes,
          })
        : null,
    [mode, exampleGapActive, exampleCursorSec, rangeMinutes],
  );

  const b1ExampleSnap = useMemo(
    () =>
      mode === "example" && exampleCompareB1
        ? getB1SyntheticSnapshot({
            cursorSec: exampleCursorSec,
            rangeMinutes,
          })
        : null,
    [mode, exampleCompareB1, exampleCursorSec, rangeMinutes],
  );

  const activeSnap: OracleSeatSnapshot =
    mode === "example" && a3ExampleSnap
      ? a3ExampleSnap
      : liveSnapshots[inspectedSeatId] ?? liveSnapshots.A3;

  // Matching real Rewind incident (strictly read-only optional bridge; never synthetic)
  const matchingRewindIncidentId = useMemo(() => {
    if (!rewindAvailable || mode === "example" || !activeSnap.clinicalEventsInRange.length) {
      return null;
    }
    for (const ev of activeSnap.clinicalEventsInRange) {
      const hit = rewindIncidents.find(
        (inc) =>
          inc.source !== "SYNTHETIC_EXAMPLE" &&
          inc.seatId === activeSnap.seatId &&
          inc.markers.some((m) => m.correlatedEventId === ev.eventId),
      );
      if (hit) return hit.id;
    }
    return null;
  }, [rewindAvailable, mode, activeSnap, rewindIncidents]);

  const focusSentenceEvidence = (link: OracleEvidenceLink) => {
    setFocusedEvidence({
      id: link.id,
      kind: link.kind,
      startSec: link.focusStartSec,
      endSec: link.focusEndSec,
    });
    setShowEvidenceDrawer(true);
  };

  const scrollToLiveAlerts = () => {
    const el = document.querySelector("[data-live-seat-status]");
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
      el.focus?.();
    }
  };

  if (!isOpen) return null;

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      data-oracle-workspace="open"
      aria-label="WatchGuard Oracle — Patient Trend Intelligence"
      onKeyDown={handleKeyDown}
      className="panel scroll-mt-16 space-y-3 border-indigo-300 bg-white p-3.5 shadow-md focus:outline-none sm:p-4"
    >
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold tracking-wide text-white">
            <TrendingUp className="h-3.5 w-3.5" />
            ORACLE
          </span>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Patient Trend Intelligence
          </h2>
          <span
            className={`rounded-md px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase ${
              mode === "example"
                ? "bg-indigo-100 text-indigo-800"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {mode === "example" ? "EXPERIMENTAL · SYNTHETIC" : "EXPERIMENTAL · READ-ONLY"}
          </span>
          {liveAlertCount > 0 && (
            <button
              type="button"
              onClick={scrollToLiveAlerts}
              title="Return focus to existing clinical alerts in Live Seat Status (no clinical action taken)"
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-700 hover:bg-rose-100"
            >
              <AlertTriangle className="h-3 w-3" />
              {liveAlertCount} live alert{liveAlertCount === 1 ? "" : "s"}
            </button>
          )}
        </div>

        {/* Range Controls + Mode Switch + Close */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 font-mono text-[10.5px] font-bold"
            title="Changing chart display range keeps the original frozen first-minute reference unchanged"
          >
            {([2, 5, 10] as OracleRangeMinutes[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setRangeMinutes(m)}
                className={`rounded-md px-2 py-0.5 transition-colors ${
                  rangeMinutes === m
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {m}m
              </button>
            ))}
          </div>

          {mode === "live" ? (
            <button
              type="button"
              onClick={() => enterA3Example({ autoPlay: false })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100"
            >
              <Play className="h-3 w-3" />
              Try A3&apos;s ten-minute story
            </button>
          ) : (
            <button
              type="button"
              onClick={exitExample}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-slate-400"
            >
              Exit example
            </button>
          )}

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Oracle panel"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-slate-300 hover:text-slate-900"
          >
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>
      </div>

      {/* Experimental Read-Only Disclosure */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600">
        <span className="flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
          <span>
            Describes observed camera-derived signal changes only — not a diagnosis, severity score, or clinical prediction. Changing chart zoom keeps the original session reference fixed.
          </span>
        </span>
      </div>

      {/* ================================================================= */}
      {/* SYNTHETIC A3 TEN-MINUTE STORY + B1 COMPARISON MODE                */}
      {/* ================================================================= */}
      {mode === "example" && a3ExampleSnap && (
        <div className="space-y-3">
          {/* Story Playback & Signature Controls */}
          <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (reducedMotion) {
                      // Step to next chapter cleanly without animation for reduced-motion preference
                      const nextChap =
                        A3_STORY_CHAPTERS.find((c) => c.secOffset > exampleCursorSec) ??
                        A3_STORY_CHAPTERS[0];
                      setExampleCursorSec(nextChap.secOffset);
                    } else {
                      setExamplePlaying(!examplePlaying);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11.5px] font-bold text-white shadow-2xs hover:bg-indigo-700"
                >
                  {reducedMotion ? (
                    <>
                      <FastForward className="h-3.5 w-3.5" />
                      Step chapter
                    </>
                  ) : examplePlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      Pause story
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      Play story
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={restartExampleStory}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restart
                </button>
                <button
                  type="button"
                  onClick={() => setExampleCompareB1(!exampleCompareB1)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    exampleCompareB1
                      ? "border-sky-500 bg-sky-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-sky-400 hover:text-sky-700"
                  }`}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  {exampleCompareB1 ? "Comparing with B1" : "Compare with B1"}
                </button>
                <button
                  type="button"
                  onClick={toggleExampleGap}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                    exampleGapActive
                      ? "border-slate-800 bg-slate-800 text-white"
                      : "border-slate-300 bg-white text-slate-800 hover:border-slate-500"
                  }`}
                >
                  <Unplug className="h-3.5 w-3.5" />
                  {exampleGapActive ? "Restore 30 s gap" : "Simulate a tracking gap"}
                </button>
              </div>

              <div className="font-mono text-xs font-bold tabular-nums text-indigo-900">
                {formatTimeHMS(a3ExampleSnap.sessionStartWallMs + exampleCursorSec * 1000)}{" "}
                <span className="font-normal text-slate-500">/ 14:30:00</span>
              </div>
            </div>

            {/* Scrub Slider + Chapter Jump Buttons */}
            <div className="space-y-1.5">
              <input
                type="range"
                aria-label="Scrub ten-minute synthetic story time"
                min={0}
                max={ORACLE_EXAMPLE_DURATION_SEC}
                step={1}
                value={exampleCursorSec}
                onChange={(e) => {
                  setExamplePlaying(false);
                  setExampleCursorSec(Number(e.target.value));
                }}
                className="h-2 w-full cursor-pointer accent-indigo-600"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {A3_STORY_CHAPTERS.map((chap) => {
                  const active =
                    exampleCursorSec >= chap.secOffset - 5 && exampleCursorSec <= chap.secOffset + 5;
                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => {
                        setExamplePlaying(false);
                        setExampleCursorSec(chap.secOffset);
                      }}
                      title={chap.description}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                        active
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                      }`}
                    >
                      {chap.timeLabel} · {chap.label}
                    </button>
                  );
                })}
                {exampleCursorSec < ORACLE_EXAMPLE_DURATION_SEC && (
                  <button
                    type="button"
                    onClick={() => {
                      setExamplePlaying(false);
                      setExampleCursorSec(ORACLE_EXAMPLE_DURATION_SEC);
                    }}
                    className="ml-auto inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 hover:bg-indigo-50"
                  >
                    <History className="h-3 w-3" />
                    Jump to 14:30
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* A3 Summary Card (Concise Reproducible Summary + Actions) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-xs font-bold text-slate-900">
                  A3 · Synthetic example · 14:20–{formatTimeHM(a3ExampleSnap.sessionStartWallMs + exampleCursorSec * 1000)}
                </span>
                {exampleCursorSec < ORACLE_EXAMPLE_DURATION_SEC && (
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-mono text-[9.5px] font-bold text-indigo-800">
                    Viewing history
                  </span>
                )}
                {exampleGapActive && (
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[9.5px] font-bold text-white">
                    30 s tracking gap active [14:29:20–14:29:50)
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowEvidenceDrawer(!showEvidenceDrawer)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
              >
                <Eye className="h-3.5 w-3.5" />
                {showEvidenceDrawer ? "Hide evidence" : "Show evidence"}
              </button>
            </div>

            {/* Clickable Summary Sentences */}
            <div className="mt-2 space-y-1 text-xs leading-relaxed text-slate-800">
              {a3ExampleSnap.summarySentences.length > 0 ? (
                a3ExampleSnap.summarySentences.map((link) => {
                  const isFocused = focusedEvidence?.id === link.id;
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => focusSentenceEvidence(link)}
                      className={`mr-1.5 inline rounded px-1 py-0.5 text-left transition-colors ${
                        isFocused
                          ? "bg-indigo-100 font-semibold text-indigo-950 underline decoration-indigo-500"
                          : "hover:bg-indigo-50 hover:text-indigo-900"
                      }`}
                    >
                      {link.sentence}
                    </button>
                  );
                })
              ) : (
                <p className="text-slate-600">{a3ExampleSnap.statusDetail}</p>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-mono text-slate-600">
                {a3ExampleSnap.gesturesInRange.length} distinct gesture episode
                {a3ExampleSnap.gesturesInRange.length === 1 ? "" : "s"} in displayed range
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-600">
                Action: <strong className="text-slate-800">Review measurements</strong>
              </span>
            </div>
          </div>

          {/* Evidence Drawer (links sentences to exact periods, denominators & calculations) */}
          {showEvidenceDrawer && (
            <div
              data-oracle-evidence-drawer="open"
              className="rounded-xl border border-indigo-200 bg-white p-3 shadow-2xs"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-indigo-800">
                  Supporting Evidence &amp; Calculations · Seat A3
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowEvidenceDrawer(false);
                    setFocusedEvidence(null);
                  }}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                >
                  Close evidence
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {a3ExampleSnap.summarySentences.map((link) => (
                  <div
                    key={link.id}
                    className={`rounded-lg border p-2.5 text-[11px] ${
                      focusedEvidence?.id === link.id
                        ? "border-indigo-400 bg-indigo-50/60"
                        : "border-slate-200 bg-slate-50/50"
                    }`}
                  >
                    <div className="font-mono text-[10px] font-bold uppercase text-indigo-700">
                      {link.metricLabel}
                    </div>
                    <div className="mt-1 font-medium text-slate-900">{link.periodLabel}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-600">
                      {link.coverageLabel}
                    </div>
                    <p className="mt-1 text-[10.5px] leading-snug text-slate-600">
                      {link.calculationNote}
                    </p>
                  </div>
                ))}
              </div>
              {a3ExampleSnap.gesturesInRange.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 font-mono text-[10px] text-slate-600">
                  <span className="font-bold text-slate-700">Confirmed gestures:</span>
                  {a3ExampleSnap.gesturesInRange.map((g) => (
                    <span
                      key={g.id}
                      className="rounded border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-indigo-800"
                    >
                      ◆ {formatTimeHMS(a3ExampleSnap.sessionStartWallMs + g.onsetMs)} ({g.zones.join("+")})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Main Charts: Single A3 OR Side-by-Side A3 vs B1 Comparison (each against its own reference!) */}
          <div className={exampleCompareB1 && b1ExampleSnap ? "grid gap-3 xl:grid-cols-2" : "space-y-3"}>
            {/* A3 Column */}
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    A3
                  </span>
                  <span className="text-xs font-bold text-slate-900">
                    Synthetic example · Compared with A3&apos;s own 14:20–14:21 reference
                  </span>
                </div>
                <span className="font-mono text-[10px] text-slate-500">
                  {a3ExampleSnap.observedValidSeconds} s observed
                </span>
              </div>
              <MetricComparisonTable snapshot={a3ExampleSnap} />
              <OracleCharts
                snapshot={a3ExampleSnap}
                rangeMinutes={rangeMinutes}
                scrubSec={scrubSec}
                onScrubSec={setScrubSec}
                focusedEvidence={focusedEvidence}
                compact={exampleCompareB1}
              />
            </div>

            {/* B1 Comparison Column */}
            {exampleCompareB1 && b1ExampleSnap && (
              <div
                data-oracle-b1-comparison="open"
                className="space-y-2.5 rounded-xl border border-sky-200 bg-sky-50/30 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-sky-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      B1
                    </span>
                    <span className="text-xs font-bold text-slate-900">
                      Synthetic comparison · Compared with B1&apos;s own 14:20–14:21 reference
                    </span>
                  </div>
                  <span className="rounded bg-sky-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-sky-800">
                    Phone guard active (2 × 15 s)
                  </span>
                </div>
                <div className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                  {b1ExampleSnap.summarySentences.map((s) => s.sentence).join(" ")}
                </div>
                <MetricComparisonTable snapshot={b1ExampleSnap} />
                <OracleCharts
                  snapshot={b1ExampleSnap}
                  rangeMinutes={rangeMinutes}
                  scrubSec={scrubSec}
                  onScrubSec={setScrubSec}
                  compact
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* LIVE SESSION OBSERVATION MODE                                     */}
      {/* ================================================================= */}
      {mode === "live" && (
        <div className="grid gap-3 lg:grid-cols-[290px_minmax(0,1fr)]">
          {/* Left: Fixed-Order A1-B4 Seat Overview (NEVER sorted/ranked by health risk!) */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                Seats A1–B4 (Fixed order)
              </span>
              <span className="font-mono text-[9.5px] text-slate-400">Session only</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
              {ORACLE_SEAT_IDS.map((seatId) => {
                const snap = liveSnapshots[seatId];
                if (!snap) return null;
                const active = seatId === inspectedSeatId;
                const badge = overviewBadge(snap.overviewState);
                return (
                  <button
                    key={seatId}
                    type="button"
                    data-oracle-seat-row={seatId}
                    onClick={() => {
                      setScrubSec(null);
                      setInspectedSeat(seatId);
                    }}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                      active
                        ? "border-indigo-400 bg-indigo-50/70 ring-1 ring-indigo-200"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-xs font-bold text-slate-900">
                          {seatId}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 font-mono text-[8.5px] font-bold leading-none ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[9.5px] text-slate-500">
                        {snap.sourceLabel}
                        {snap.observedValidSeconds > 0 ? ` · ${snap.observedValidSeconds}s` : ""}
                      </div>
                    </div>
                    <MiniSparkline values={snap.sparklineFacial} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Live Inspected Seat Detail */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-sm font-bold text-slate-900">
                    Seat {activeSnap.seatId}
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                    {activeSnap.sourceLabel}
                  </span>
                  {activeSnap.isPlayback && (
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-800">
                      Playback
                    </span>
                  )}
                  {activeSnap.isViewingHistory && (
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-indigo-800">
                      Viewing history
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[10px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Start: {formatTimeHMS(activeSnap.sessionStartWallMs)}
                  </span>
                  <span>Observed: {activeSnap.observedValidSeconds} s</span>
                  <span>
                    Last valid:{" "}
                    {activeSnap.lastValidAgeMs !== null
                      ? `${Math.floor(activeSnap.lastValidAgeMs / 1000)} s ago`
                      : "None yet"}
                  </span>
                  {activeSnap.lightingDisclosure === "unknown" &&
                    activeSnap.observedValidSeconds > 0 && (
                      <span className="text-amber-700">Lighting quality unknown</span>
                    )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeSnap.isViewingHistory && (
                  <button
                    type="button"
                    onClick={() => {
                      setScrubSec(null);
                      jumpToLatest();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
                  >
                    Jump to latest
                  </button>
                )}
                {matchingRewindIncidentId && (
                  <button
                    type="button"
                    onClick={() => {
                      useRewindStore.getState().openIncident(matchingRewindIncidentId);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
                  >
                    Open replay
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setScrubSec(null);
                    startNewLocalObservation(activeSnap.seatId);
                  }}
                  title="Clears only local Oracle history & reference for this seat if the occupant changed. Does not alter clinical analyzer, alerts, or seat assignment."
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-slate-300"
                >
                  <RefreshCcw className="h-3 w-3" />
                  Start new observation
                </button>
              </div>
            </div>

            {/* Empty / Non-Optical / Collecting Guidance */}
            {activeSnap.sourceKind === "unassigned" ||
            activeSnap.sourceKind === "remote_telemetry" ||
            activeSnap.sourceKind === "simulation" ||
            activeSnap.sourceKind === "synthetic_fallback" ? (
              <div className="space-y-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <div className="space-y-1 text-xs text-slate-700">
                    <div className="font-bold text-slate-900">{activeSnap.statusDetail}</div>
                    <p className="text-[11px] text-slate-600">
                      Oracle never uses seeded showcase history or simulation status changes to invent a continuous biometric trend. Bind Demo CCTV or Live Camera to collect real local evidence, or explore the deterministic 10-minute synthetic walkthrough below.
                    </p>
                  </div>
                </div>

                {/* Show actually observed simulation scenario transitions if any occurred */}
                {activeSnap.sourceKind === "simulation" &&
                  activeSnap.scenarioTransitions.length > 0 && (
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="mb-1 font-mono text-[10px] font-bold uppercase text-slate-500">
                        Observed Simulation Scenario Transitions ({activeSnap.scenarioTransitions.length})
                      </div>
                      <div className="max-h-28 space-y-1 overflow-y-auto font-mono text-[10.5px] text-slate-700">
                        {activeSnap.scenarioTransitions.slice(-8).reverse().map((tr) => (
                          <div key={tr.id} className="flex items-center justify-between gap-2">
                            <span>{tr.label}</span>
                            <span className="text-slate-400">{formatTimeHMS(tr.wallMs)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => enterA3Example({ autoPlay: false })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11.5px] font-bold text-white shadow-2xs hover:bg-indigo-700"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Try A3&apos;s ten-minute story
                  </button>
                  <span className="text-[10.5px] text-slate-500">
                    Works offline with no webcam or credentials.
                  </span>
                </div>
              </div>
            ) : (
              /* Active Live / Playback Observation Detail */
              <div className="space-y-3">
                {/* What Changed Summary */}
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-800">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                      What changed?
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      Silent occupant changes cannot be identified automatically
                    </span>
                  </div>
                  {activeSnap.summarySentences.length > 0 ? (
                    <div className="space-x-1 leading-relaxed">
                      {activeSnap.summarySentences.map((link) => (
                        <button
                          key={link.id}
                          type="button"
                          onClick={() => focusSentenceEvidence(link)}
                          className="inline rounded px-1 py-0.5 text-left hover:bg-indigo-100"
                        >
                          {link.sentence}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-600">{activeSnap.statusDetail}</p>
                  )}
                </div>

                <MetricComparisonTable snapshot={activeSnap} />

                <OracleCharts
                  snapshot={activeSnap}
                  rangeMinutes={rangeMinutes}
                  scrubSec={scrubSec}
                  onScrubSec={(sec) => {
                    setScrubSec(sec);
                    if (sec === null) {
                      if (liveCursorMs !== null) jumpToLatest();
                    } else {
                      setLiveCursorMs(activeSnap.sessionStartMs + (sec + 1) * 1000);
                    }
                  }}
                  focusedEvidence={focusedEvidence}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default memo(OracleWorkspace);
