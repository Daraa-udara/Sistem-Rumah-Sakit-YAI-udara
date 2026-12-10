"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  FileText,
  HeartPulse,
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
import SbarReportModal from "./SbarReportModal";

const GRID = "rgba(0, 240, 255, 0.08)";

export default function TriageQueuePanel() {
  const seats = useWardStore((s) => s.seats);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const historyMap = useWardStore((s) => s.biometricHistory);
  const dispatchNurseToSeat = useWardStore((s) => s.dispatchNurseToSeat);
  const markSeatCheckedSleeping = useWardStore((s) => s.markSeatCheckedSleeping);
  const [sbarSeat, setSbarSeat] = useState<SeatState | null>(null);

  const focusedSeat = seats.find((s) => s.id === selectedSeatId) ?? seats[0];
  const series = historyMap[focusedSeat.id] ?? [];
  const activeAlerts = sortSeatsByUrgency(seats).filter((s) => isAlertStatus(s.status));

  return (
    <section className="panel space-y-4 p-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl border border-[#FF0055]/50 bg-[#FF0055]/15 text-[#FF5C93] shadow-[0_0_16px_rgba(255,0,85,0.28)]">
            <HeartPulse className="h-4 w-4" />
          </span>
          <div>
            <h2 className="panel-title">
              Frontdesk Triage Priority Queue &amp; Live Biometric Telemetry
            </h2>
            <p className="text-[11px] text-slate-400">
              Focused: <span className="font-mono font-bold text-[#00F0FF]">{focusedSeat.label}</span> ({focusedSeat.patientCode}) · Instant Nurse Escalation &amp; SBAR Handoff
            </p>
          </div>
        </div>

        {activeAlerts.length > 0 ? (
          <span className="chip border border-[#FF0055]/60 bg-[#FF0055]/18 text-[#FF85AE]">
            <AlertTriangle className="h-3 w-3" />
            {activeAlerts.length} Active Triage Alert{activeAlerts.length > 1 ? "s" : ""}
          </span>
        ) : (
          <span className="chip border border-[#00FF9D]/40 bg-[#00FF9D]/12 text-[#00FF9D]">
            <ShieldCheck className="h-3 w-3" />
            All Waiting Patients Stable
          </span>
        )}
      </div>

      {/* Live Glowing Biometric Telemetry Charts (EAR, Head Tilt °, Pain %) */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">Eye Aspect Ratio</span>
            <span className="font-mono font-bold text-[#00F0FF] glow-cyan">
              {focusedSeat.metrics.ear.toFixed(2)}
            </span>
          </div>
          <div className="mt-2 h-[88px]">
            <ResponsiveContainer>
              <AreaChart data={series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="earGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#00F0FF" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#00F0FF" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 0.42]} tick={{ fill: "#6D93B5", fontSize: 9 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#050C1C", border: "1px solid rgba(0,240,255,0.4)", borderRadius: 10, fontSize: 11 }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="ear" stroke="#00F0FF" strokeWidth={2} fill="url(#earGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">Head Tilt Angle</span>
            <span className="font-mono font-bold text-[#FF5C93] glow-crimson">
              {focusedSeat.metrics.headTiltDeg.toFixed(1)}°
            </span>
          </div>
          <div className="mt-2 h-[88px]">
            <ResponsiveContainer>
              <AreaChart data={series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="tiltGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF0055" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#FF0055" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 50]} tick={{ fill: "#6D93B5", fontSize: 9 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#050C1C", border: "1px solid rgba(255,0,85,0.45)", borderRadius: 10, fontSize: 11 }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="headTiltDeg" stroke="#FF0055" strokeWidth={2} fill="url(#tiltGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel-subtle p-3">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">Pain Grimace Index</span>
            <span className="font-mono font-bold text-[#FF8533] glow-orange">
              {focusedSeat.metrics.painScore}%
            </span>
          </div>
          <div className="mt-2 h-[88px]">
            <ResponsiveContainer>
              <AreaChart data={series} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="painGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#FF5E00" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#FF5E00" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID} vertical={false} />
                <XAxis dataKey="t" hide />
                <YAxis domain={[0, 100]} tick={{ fill: "#6D93B5", fontSize: 9 }} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ background: "#050C1C", border: "1px solid rgba(255,94,0,0.45)", borderRadius: 10, fontSize: 11 }}
                />
                <Area isAnimationActive={false} type="monotone" dataKey="painScore" stroke="#FF5E00" strokeWidth={2} fill="url(#painGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Prioritized Frontdesk Alert Queue */}
      {activeAlerts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-cyan-400/25 bg-[#040914]/70 p-5 text-center text-xs text-slate-400">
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
                    ? "code-blue-pulse border-[#FF0055] bg-[#2D0518]/80"
                    : "neon-sweep-border border-cyan-400/35 bg-[#060E20]/90"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-display text-sm font-bold text-white">{seat.label}</span>
                      <span className="font-mono text-[10px] text-cyan-300">{seat.patientCode}</span>
                    </div>
                    <div className="text-[10.5px] text-slate-400">{seat.zoneLabel}</div>
                  </div>
                  <span
                    className="chip border"
                    style={{
                      borderColor: `${meta.hex}80`,
                      backgroundColor: `${meta.hex}24`,
                      color: meta.hex,
                    }}
                  >
                    {meta.shortLabel}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[10.5px] text-slate-200">
                  <span>EAR <b className="text-[#00F0FF]">{seat.metrics.ear.toFixed(2)}</b></span>
                  <span>TILT <b className="text-white">{seat.metrics.headTiltDeg.toFixed(1)}°</b></span>
                  <span>PAIN <b className="text-[#FF8533]">{seat.metrics.painScore}%</b></span>
                  {seat.metrics.eyesClosedSec > 0 && (
                    <span>CLOSED <b className="text-[#FFB800]">{Math.round(seat.metrics.eyesClosedSec)}s</b></span>
                  )}
                </div>

                <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-slate-300">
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
                    <FileText className="h-3.5 w-3.5 text-[#D48BFF]" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Focused Seat Quick SBAR Strip */}
      <div className="panel-subtle flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
        <div className="flex items-center gap-2 text-slate-300">
          <Activity className="h-3.5 w-3.5 text-[#00F0FF]" />
          <span>
            Selected Bay <strong className="text-white">{focusedSeat.label}</strong> ({focusedSeat.chiefComplaint})
          </span>
        </div>
        <button
          onClick={() => setSbarSeat(focusedSeat)}
          className="btn-ghost !border-[#B537F2]/50 !bg-[#B537F2]/15 !px-3 !py-1 !text-[11px] !text-[#E4B8FF]"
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
