"use client";

import { memo, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileText,
  HeartPulse,
  History,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus, sortSeatsByUrgency } from "@/lib/status";
import type { SeatState } from "@/lib/types";
import { isRewindEnabled } from "@/lib/rewind/config";
import { findCapturedIncidentForSeat, useRewindStore } from "@/lib/rewind/useRewindStore";

const SbarReportModal = dynamic(() => import("./SbarReportModal"), { ssr: false });

const GRID = "#E2E8F0";

function TriageQueuePanel() {
  const seats = useWardStore((s) => s.seats);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  // Atomic selector: only subscribes to the focused seat's biometric history
  const rawSeries = useWardStore((s) => s.biometricHistory[s.selectedSeatId]);
  const dispatchNurseToSeat = useWardStore((s) => s.dispatchNurseToSeat);
  const markSeatCheckedSleeping = useWardStore((s) => s.markSeatCheckedSleeping);
  const rewindEnabled = isRewindEnabled();
  const rewindIncidents = useRewindStore((s) => (rewindEnabled ? s.incidents : null));
  const openRewindIncident = useRewindStore((s) => s.openIncident);
  const [sbarSeat, setSbarSeat] = useState<SeatState | null>(null);

  const focusedSeat = useMemo(
    () => seats.find((s) => s.id === selectedSeatId) ?? seats[0],
    [seats, selectedSeatId],
  );
  // Cap rolling chart points at 20 samples for instant zero-lag Recharts redraws
  const series = useMemo(() => (rawSeries ? rawSeries.slice(-20) : []), [rawSeries]);
  const activeAlerts = useMemo(
    () => sortSeatsByUrgency(seats).filter((s) => isAlertStatus(s.status)),
    [seats],
  );

  return (
    <section className="panel space-y-4 p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600">
            <HeartPulse className="h-4 w-4" />
          </span>
          <div>
            <h2 className="panel-title">
              Frontdesk Triage Priority Queue &amp; Live Biometric Telemetry
            </h2>
            <p className="text-[11.5px] text-slate-600">
              Focused: <span className="font-mono font-bold text-sky-700">{focusedSeat.label}</span> ({focusedSeat.patientCode}) · Instant Nurse Escalation &amp; SBAR Handoff
            </p>
          </div>
        </div>

        {activeAlerts.length > 0 ? (
          <span className="chip border border-rose-300 bg-rose-50 text-rose-700">
            <AlertTriangle className="h-3 w-3" />
            {activeAlerts.length} Active Triage Alert{activeAlerts.length > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="chip border border-emerald-200 bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-3 w-3" />
            All Waiting Patients Stable
          </span>
        )}
      </div>

      {/* Live Biometric Telemetry Charts (EAR, Head Tilt °, Pain %) */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-600">Eye Aspect Ratio</span>
            <span className="font-mono font-bold text-sky-700">
              {focusedSeat.metrics.ear.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 h-[88px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="earGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 0.42]} tick={{ fill: "#475569", fontSize: 9.5 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 10, fontSize: 11, color: "#0F172A" }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="ear" stroke="#0284C7" strokeWidth={2} fill="url(#earGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-600">Head Tilt Angle</span>
            <span className="font-mono font-bold text-rose-600">
              {focusedSeat.metrics.headTiltDeg.toFixed(1)}°
            </span>
          </div>
          <div className="mt-2 h-[88px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="tiltGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E11D48" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#E11D48" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 50]} tick={{ fill: "#475569", fontSize: 9.5 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 10, fontSize: 11, color: "#0F172A" }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="headTiltDeg" stroke="#E11D48" strokeWidth={2} fill="url(#tiltGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-600">Pain Grimace Index</span>
            <span className="font-mono font-bold text-orange-600">
              {focusedSeat.metrics.painScore}%
            </span>
          </div>
          <div className="mt-2 h-[88px] min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="painGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EA580C" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#EA580C" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 100]} tick={{ fill: "#475569", fontSize: 9.5 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#FFFFFF", border: "1px solid #CBD5E1", borderRadius: 10, fontSize: 11, color: "#0F172A" }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="painScore" stroke="#EA580C" strokeWidth={2} fill="url(#painGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Prioritized Frontdesk Alert Queue */}
      {activeAlerts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
          No distressed waiting patients right now. Click any seat in 2D Simulation, 3D View, or Demo CCTV to test emergency escalations.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {activeAlerts.map((seat) => {
            const meta = getStatusMeta(seat.status);
            const isCodeBlue = seat.status === "CRITICAL_FAINT";
            return (
              <div
                key={seat.id}
                onClick={() => selectSeat(seat.id)}
                className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                  isCodeBlue
                    ? "code-blue-pulse border-rose-400 bg-rose-50/90"
                    : "border-amber-300 bg-amber-50/60"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-sm font-bold text-slate-900">{seat.label}</span>
                      <span className="font-mono text-[10px] font-semibold text-sky-700">{seat.patientCode}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-600">{seat.zoneLabel}</div>
                  </div>
                  <span
                    className="chip border"
                    style={{
                      borderColor: `${meta.hex}45`,
                      backgroundColor: `${meta.hex}15`,
                      color: meta.hex,
                    }}
                  >
                    {meta.shortLabel}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[10.5px] text-slate-700">
                  <span>EAR <b className="text-sky-700">{seat.metrics.ear.toFixed(2)}</b></span>
                  <span>TILT <b className="text-slate-900">{seat.metrics.headTiltDeg.toFixed(1)}°</b></span>
                  <span>PAIN <b className="text-orange-600">{seat.metrics.painScore}%</b></span>
                  {seat.metrics.eyesClosedSec > 0 && (
                    <span>CLOSED <b className="text-amber-700">{Math.round(seat.metrics.eyesClosedSec)}s</b></span>
                  )}
                </div>

                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                  {seat.aiTriageNote}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() =>
                      dispatchNurseToSeat(seat.id, { actor: "frontdesk", escortToDoctor: true })
                    }
                    className="btn-danger flex-1 !px-2.5 !py-1.5 !text-[10.5px]"
                  >
                    <Stethoscope className="h-3.5 w-3.5" />
                    Dispatch Nurse / Doctor
                  </button>
                  <button
                    onClick={() => markSeatCheckedSleeping(seat.id, "frontdesk")}
                    className="btn-emerald !px-2.5 !py-1.5 !text-[10.5px]"
                    title="Verify sleeping & reset timer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Checked
                  </button>
                  <button
                    onClick={() => setSbarSeat(seat)}
                    className="btn-ghost !px-2 !py-1.5 !text-[10.5px]"
                    title="Generate Gemini SBAR Clinical Handoff Report"
                  >
                    <FileText className="h-3.5 w-3.5 text-violet-600" />
                  </button>
                  {rewindEnabled &&
                    rewindIncidents &&
                    (() => {
                      const matched = findCapturedIncidentForSeat(rewindIncidents, seat.id);
                      if (!matched) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => openRewindIncident(matched.id, window.scrollY)}
                          className="btn-ghost !border-sky-200 !bg-sky-50 !px-2 !py-1.5 !text-[10.5px] !text-sky-800 hover:!bg-sky-100"
                          title="Open read-only 3D Rewind replay for this captured alert"
                        >
                          <History className="h-3.5 w-3.5 text-sky-600" />
                          Replay incident
                        </button>
                      );
                    })()}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Focused Seat Quick SBAR Strip */}
      <div className="panel-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 text-slate-700">
          <Activity className="h-3.5 w-3.5 text-sky-600" />
          <span>
            Selected Bay <strong className="text-slate-900">{focusedSeat.label}</strong> ({focusedSeat.chiefComplaint})
          </span>
        </div>
        <button
          onClick={() => setSbarSeat(focusedSeat)}
          className="btn-ghost !border-violet-200 !bg-violet-50 !px-3 !py-1 !text-[11px] !text-violet-700 hover:!bg-violet-100"
        >
          <FileText className="h-3.5 w-3.5" />
          Generate Gemini SBAR Report
        </button>
      </div>

      <AnimatePresence>
        {sbarSeat && <SbarReportModal seat={sbarSeat} onClose={() => setSbarSeat(null)} />}
      </AnimatePresence>
    </section>
  );
}

export default memo(TriageQueuePanel);
