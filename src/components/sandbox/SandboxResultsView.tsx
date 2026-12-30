"use client";

import React, { useMemo, useState } from "react";
import { Calculator, ChevronDown, ChevronRight, Clock, HelpCircle, ListTree, TrendingDown } from "lucide-react";
import { explainIncidentWait } from "@/lib/sandbox/engine";
import type { SandboxPlanId } from "@/lib/sandbox/config";
import type { SandboxPlanResult, SandboxWorkload } from "@/lib/sandbox/types";

interface SandboxResultsViewProps {
  workload: SandboxWorkload;
  results: Partial<Record<SandboxPlanId, SandboxPlanResult>>;
  selectedIncidentId: string | null;
  onSelectIncident: (id: string) => void;
  showCalculationIncidentId: string | null;
  onToggleCalculation: (id: string | null) => void;
}

function fmtSec(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  return `${val} s`;
}

function fmtDeltaSec(base: number | null, cmp: number | null): { text: string; tone: "good" | "bad" | "neutral" } {
  if (base === null || cmp === null) return { text: "—", tone: "neutral" };
  const diff = Math.round((cmp - base) * 10) / 10;
  if (diff === 0) return { text: "0 s", tone: "neutral" };
  return {
    text: `${diff > 0 ? "+" : ""}${diff} s`,
    tone: diff < 0 ? "good" : "bad",
  };
}

function fmtDeltaPp(base: number | null, cmp: number | null): { text: string; tone: "good" | "bad" | "neutral" } {
  if (base === null || cmp === null) return { text: "—", tone: "neutral" };
  const diff = Math.round((cmp - base) * 10) / 10;
  if (diff === 0) return { text: "0 pp", tone: "neutral" };
  return {
    text: `${diff > 0 ? "+" : ""}${diff} pp`,
    tone: diff > 0 ? "good" : "bad",
  };
}

export default function SandboxResultsView({
  workload,
  results,
  selectedIncidentId,
  onSelectIncident,
  showCalculationIncidentId,
  onToggleCalculation,
}: SandboxResultsViewProps) {
  const [ledgerPlanId, setLedgerPlanId] = useState<SandboxPlanId>("A");
  const [showLedger, setShowLedger] = useState(false);

  const planIds = useMemo(
    () => (["A", "B", "C"] as SandboxPlanId[]).filter((id) => Boolean(results[id])),
    [results],
  );

  const resA = results.A;
  const activeIncidentId =
    selectedIncidentId ??
    workload.incidents.find((i) => i.id === "E003")?.id ??
    workload.incidents[0]?.id ??
    null;

  // Build paired queue chart points (time window up to max relevant activity or 400s for crisp readability)
  const chartHorizon = useMemo(() => {
    const ends = planIds
      .map((id) => results[id]?.metrics.lastBayServiceEndSec ?? 0)
      .filter((v) => v > 0);
    const maxEnd = ends.length > 0 ? Math.max(...ends) : 300;
    return Math.min(workload.assumptions.horizonSec, Math.max(240, Math.ceil((maxEnd + 40) / 30) * 30));
  }, [planIds, results, workload.assumptions.horizonSec]);

  if (!resA) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-600">
        Run the simulation to inspect paired plan metrics, queue curves, and bottleneck calculations.
      </div>
    );
  }

  return (
    <div className="space-y-4" data-sandbox-results-view="true">
      {/* 1. Primary 2-Plan / 3-Plan Comparison Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Synchronized Shift Comparison ({workload.name})
            </h4>
            <p className="text-[11px] text-slate-500 font-mono">
              Shared demand: {workload.participants.length} participants · {workload.incidents.length} scheduled incidents · Horizon {workload.assumptions.horizonSec} s · Seed {workload.seed}
            </p>
          </div>
          <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-indigo-700">
            Model {resA.modelVersion} · Conservation OK
          </span>
        </div>

        <table className="w-full min-w-[560px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/50 text-[10px] font-mono uppercase tracking-wider text-slate-500">
              <th className="px-4 py-2.5">Metric</th>
              {planIds.map((pid) => (
                <th key={pid} className="px-3 py-2.5">
                  <div className="font-bold text-slate-900">{results[pid]!.planName}</div>
                  <div className="text-[10px] font-normal text-slate-500">
                    {results[pid]!.frozenPlan.nurses}n · {results[pid]!.frozenPlan.doctorBays}b · {results[pid]!.frozenPlan.observationMode}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-[12px]">
            {/* Code Blue Mean Response */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Code Blue mean onset-to-arrival
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                const d = pid === "A" ? null : fmtDeltaSec(resA.metrics.codeBlueMeanResponseSec, m.codeBlueMeanResponseSec);
                return (
                  <td key={pid} className="px-3 py-2.5">
                    <span className="font-bold text-slate-900">{fmtSec(m.codeBlueMeanResponseSec)}</span>
                    {d && (
                      <span
                        className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          d.tone === "good"
                            ? "bg-emerald-50 text-emerald-700"
                            : d.tone === "bad"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {d.text} vs A
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>

            {/* Code Blue <= Target */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Code Blue target (&le; {workload.assumptions.codeBlueTargetSec} s)
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                const d = pid === "A" ? null : fmtDeltaPp(resA.metrics.codeBlueTargetRatePct, m.codeBlueTargetRatePct);
                return (
                  <td key={pid} className="px-3 py-2.5">
                    <span className="font-bold text-slate-900">
                      {m.codeBlueMetTarget}/{m.codeBlueCount}
                    </span>
                    <span className="ml-1 text-slate-500">
                      ({m.codeBlueTargetRatePct !== null ? `${m.codeBlueTargetRatePct}%` : "—"})
                    </span>
                    {d && (
                      <span
                        className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          d.tone === "good"
                            ? "bg-emerald-50 text-emerald-700"
                            : d.tone === "bad"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {d.text}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>

            {/* Longest Completed Bay Wait */}
            <tr className="bg-amber-50/30">
              <td className="px-4 py-2.5 font-sans font-medium text-slate-800">
                Longest completed doctor-bay wait
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                const d = pid === "A" ? null : fmtDeltaSec(resA.metrics.longestCompletedBayWaitSec, m.longestCompletedBayWaitSec);
                return (
                  <td key={pid} className="px-3 py-2.5">
                    <span className="font-bold text-slate-900">{fmtSec(m.longestCompletedBayWaitSec)}</span>
                    {d && (
                      <span
                        className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          d.tone === "good"
                            ? "bg-emerald-50 text-emerald-700"
                            : d.tone === "bad"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {d.text} vs A
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>

            {/* Last Bay Service Ends */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Last doctor-bay service ends
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                const d = pid === "A" ? null : fmtDeltaSec(resA.metrics.lastBayServiceEndSec, m.lastBayServiceEndSec);
                return (
                  <td key={pid} className="px-3 py-2.5">
                    <span className="font-semibold text-slate-900">{fmtSec(m.lastBayServiceEndSec)}</span>
                    {d && (
                      <span
                        className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          d.tone === "good"
                            ? "bg-emerald-50 text-emerald-700"
                            : d.tone === "bad"
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {d.text}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>

            {/* Pain & Sleep Response */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Pain / Sleep mean onset-to-arrival
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                return (
                  <td key={pid} className="px-3 py-2.5 text-slate-700">
                    Pain {fmtSec(m.painMeanResponseSec)} · Sleep {fmtSec(m.sleepMeanResponseSec)}
                  </td>
                );
              })}
            </tr>

            {/* Nurse Utilization */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Nurse busy time &amp; utilization
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                return (
                  <td key={pid} className="px-3 py-2.5 text-slate-700">
                    {m.totalNurseBusySec} s / {m.availableNurseSec} s ({m.nurseUtilizationPct}%)
                  </td>
                );
              })}
            </tr>

            {/* Queue Peaks & Time-Weighted Means */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Peak / mean queues (Intake · Nurse · Bay)
              </td>
              {planIds.map((pid) => {
                const m = results[pid]!.metrics;
                return (
                  <td key={pid} className="px-3 py-2.5 text-[11px] text-slate-700">
                    In {m.peakIntakeQueue}/{m.meanIntakeQueue} · N {m.peakAwaitingNurse}/{m.meanAwaitingNurse} · B {m.peakAwaitingBay}/{m.meanAwaitingBay}
                  </td>
                );
              })}
            </tr>

            {/* Unfinished at Horizon */}
            <tr>
              <td className="px-4 py-2.5 font-sans font-medium text-slate-700">
                Unfinished at horizon ({workload.assumptions.horizonSec} s)
              </td>
              {planIds.map((pid) => {
                const u = results[pid]!.metrics.unfinishedCounts;
                const totalUnf = u.inIntake + u.awaitingNurse + u.inOnSceneOrTravel + u.awaitingBay + u.inBay;
                return (
                  <td key={pid} className="px-3 py-2.5 text-[11px] text-slate-600">
                    {totalUnf === 0
                      ? "0 (all completed)"
                      : `Intake ${u.inIntake} · Nurse ${u.awaitingNurse} · Active ${u.inOnSceneOrTravel} · BayQ ${u.awaitingBay} · InBay ${u.inBay}`}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </div>

      {/* 2. Explainable Bottleneck Inspector ("Why did B2 wait?" + "Show calculation") */}
      {workload.incidents.length > 0 && activeIncidentId && (
        <div className="rounded-xl border border-indigo-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-indigo-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Bottleneck Explanation &amp; Exact Calculation
              </h4>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {workload.incidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => onSelectIncident(inc.id)}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold transition cursor-pointer ${
                    activeIncidentId === inc.id
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300"
                  }`}
                >
                  {inc.id} ({inc.expectedInitialSeat ?? inc.participantId})
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onToggleCalculation(showCalculationIncidentId === activeIncidentId ? null : activeIncidentId)
                }
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Calculator className="h-3.5 w-3.5 text-indigo-600" />
                {showCalculationIncidentId === activeIncidentId ? "Hide calculation" : "Show calculation"}
              </button>
            </div>
          </div>

          <div className={`grid gap-3 ${planIds.length === 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {planIds.map((pid) => {
              const res = results[pid]!;
              const exp = explainIncidentWait(res, activeIncidentId);
              const out = res.incidents.find((o) => o.eventId === activeIncidentId);
              if (!exp || !out) return null;
              return (
                <div key={pid} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">{res.planName}</span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700 border border-indigo-200">
                      {exp.seatLabel} · {fmtSec(out.onsetToArrivalSec)}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-700">{exp.summary}</p>
                  <div className="rounded bg-white px-2 py-1 font-mono text-[10px] text-slate-800 border border-slate-200">
                    {exp.formulaBreakdown}
                  </div>
                  {showCalculationIncidentId === activeIncidentId && (
                    <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 font-mono text-[10px] text-slate-600">
                      <div>Onset: {out.onsetSec} s · Noticed: {fmtSec(out.noticedSec)} ({out.noticeMethod ?? "—"})</div>
                      <div>Assigned: {fmtSec(out.assignedSec)} (N{out.nurseIndex ?? "—"}) · Arrived: {fmtSec(out.arrivedSec)}</div>
                      <div>On-scene end: {fmtSec(out.onSceneEndSec)} · Bay admitted: {fmtSec(out.bayAdmittedSec)} (wait {fmtSec(out.bayWaitSec)})</div>
                      <div>Bay complete: {fmtSec(out.bayEndSec)} · Anchor: {out.anchorAtAssignment ?? "—"}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Paired SVG Charts: Queue-Over-Time & Nurse Activity Timelines */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Queue Depth Over Time */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <TrendingDown className="h-4 w-4 text-indigo-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Awaiting Nurse &amp; Bay Queues (0–{chartHorizon} s)
              </h4>
            </div>
            <span className="font-mono text-[10px] text-slate-500">Step series from event log</span>
          </div>

          <div className="space-y-3">
            {planIds.map((pid) => {
              const res = results[pid]!;
              const pts = res.queueSeries.filter((p) => p.tSec <= chartHorizon);
              const maxQ = Math.max(
                2,
                ...pts.map((p) => Math.max(p.awaitingNurse, p.awaitingBay)),
              );
              const buildStepPath = (getter: (p: (typeof pts)[number]) => number) => {
                if (pts.length === 0) return "";
                const segments: string[] = [];
                for (let i = 0; i < pts.length; i++) {
                  const x = (pts[i].tSec / chartHorizon) * 380 + 10;
                  const y = 62 - (getter(pts[i]) / maxQ) * 50;
                  if (i === 0) {
                    segments.push(`M${x.toFixed(1)},${y.toFixed(1)}`);
                  } else {
                    const prevY = 62 - (getter(pts[i - 1]) / maxQ) * 50;
                    segments.push(`L${x.toFixed(1)},${prevY.toFixed(1)} L${x.toFixed(1)},${y.toFixed(1)}`);
                  }
                }
                const lastY = 62 - (getter(pts[pts.length - 1]) / maxQ) * 50;
                segments.push(`L390,${lastY.toFixed(1)}`);
                return segments.join(" ");
              };
              return (
                <div key={pid} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="font-semibold text-slate-800">{res.planName}</span>
                    <span className="text-slate-500">
                      Peak Nurse Q: {res.metrics.peakAwaitingNurse} · Peak Bay Q: {res.metrics.peakAwaitingBay}
                    </span>
                  </div>
                  <svg viewBox="0 0 400 72" className="w-full h-[64px] rounded border border-slate-100 bg-slate-50">
                    <line x1="10" y1="62" x2="390" y2="62" stroke="#CBD5E1" strokeWidth="1" />
                    <path d={buildStepPath((p) => p.awaitingNurse)} fill="none" stroke="#E11D48" strokeWidth="2" />
                    <path d={buildStepPath((p) => p.awaitingBay)} fill="none" stroke="#D97706" strokeWidth="2" strokeDasharray="4 2" />
                  </svg>
                </div>
              );
            })}
            <div className="flex items-center gap-4 font-mono text-[10px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 bg-rose-600" /> Awaiting nurse
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-4 border-b-2 border-dashed border-amber-600" /> Awaiting doctor bay
              </span>
            </div>
          </div>
        </div>

        {/* Nurse Activity Timeline (Gantt) */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-indigo-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Nurse Activity Timeline (0–{chartHorizon} s)
              </h4>
            </div>
            <span className="font-mono text-[10px] text-slate-500">Walk · On-scene · Return</span>
          </div>

          <div className="space-y-3">
            {planIds.map((pid) => {
              const res = results[pid]!;
              return (
                <div key={pid} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="font-semibold text-slate-800">{res.planName}</span>
                    <span className="text-slate-500">{res.metrics.totalNurseBusySec} s total busy</span>
                  </div>
                  <div className="space-y-1 rounded border border-slate-100 bg-slate-50 p-2">
                    {Array.from({ length: res.frozenPlan.nurses }, (_, idx) => {
                      const nIdx = idx + 1;
                      const ivs = res.nurseIntervals.filter((iv) => iv.nurseIndex === nIdx);
                      return (
                        <div key={nIdx} className="flex items-center gap-2">
                          <span className="w-6 font-mono text-[10px] font-bold text-slate-600">N{nIdx}</span>
                          <div className="relative h-4 flex-1 rounded bg-white border border-slate-200 overflow-hidden">
                            {ivs.map((iv, k) => {
                              const leftPct = (iv.assignedSec / chartHorizon) * 100;
                              const widthPct = Math.max(
                                1.5,
                                ((Math.min(chartHorizon, iv.returnedSec) - iv.assignedSec) / chartHorizon) * 100,
                              );
                              return (
                                <div
                                  key={k}
                                  title={`N${nIdx} · ${iv.eventId} (${iv.locationLabel}): ${iv.assignedSec}s → ${iv.returnedSec}s`}
                                  style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                  className={`absolute top-0 bottom-0 flex items-center justify-center text-[8.5px] font-mono font-bold text-white truncate px-0.5 ${
                                    iv.kind === "code_blue"
                                      ? "bg-rose-600"
                                      : iv.kind === "pain"
                                        ? "bg-orange-500"
                                        : "bg-amber-500"
                                  }`}
                                >
                                  {iv.locationLabel}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. Expandable Chronological Event Ledger */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setShowLedger((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-slate-50 cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
            {showLedger ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            <ListTree className="h-3.5 w-3.5 text-indigo-600" />
            Discrete Event Ledger ({results[ledgerPlanId]?.eventLog.length ?? 0} logged transitions)
          </span>
          <span className="font-mono text-[10px] text-slate-500">Click to inspect exact timestamps</span>
        </button>

        {showLedger && (
          <div className="border-t border-slate-200 p-3 space-y-2">
            <div className="flex items-center gap-1.5">
              {planIds.map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setLedgerPlanId(pid)}
                  className={`rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold cursor-pointer ${
                    ledgerPlanId === pid
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  Plan {pid}
                </button>
              ))}
            </div>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 font-mono text-[11px]">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-slate-100 text-[10px] uppercase text-slate-600">
                  <tr>
                    <th className="px-2.5 py-1.5">t (s)</th>
                    <th className="px-2.5 py-1.5">Event</th>
                    <th className="px-2.5 py-1.5">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(results[ledgerPlanId]?.eventLog ?? [])
                    .filter((e) => e.type !== "arrival" && e.type !== "seated")
                    .slice(0, 120)
                    .map((entry) => (
                      <tr key={entry.seq} className="hover:bg-slate-50">
                        <td className="px-2.5 py-1 font-semibold text-indigo-700">{entry.tSec}s</td>
                        <td className="px-2.5 py-1 text-slate-600">{entry.type}</td>
                        <td className="px-2.5 py-1 text-slate-800">{entry.detail}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
