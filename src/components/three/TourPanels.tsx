"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Eye,
  HeartPulse,
  Pause,
  Play,
  RotateCcw,
  Stethoscope,
  X,
} from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { wardEngine } from "@/lib/wardEngine";
import { getStatusMeta } from "@/lib/status";
import type { SeatStatus } from "@/lib/types";

const LEGEND_STATUSES: SeatStatus[] = [
  "SAFE",
  "SLEEPING_WARNING",
  "PAIN_DISTRESS",
  "CRITICAL_FAINT",
  "DISPATCHED",
];

export function StatusLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-slate-200 bg-white/94 px-3 py-1.5 text-[10.5px] font-semibold text-slate-700 shadow-md">
      {LEGEND_STATUSES.map((st) => {
        const meta = getStatusMeta(st);
        return (
          <span key={st} className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: meta.hex }}
            />
            {meta.shortLabel}
          </span>
        );
      })}
    </div>
  );
}

export function SurgeTourControl({ compact = false }: { compact?: boolean }) {
  const running = useWardStore((s) => s.sim.running);
  const seats = useWardStore((s) => s.seats);
  const activeAlerts = seats.filter(
    (s) =>
      s.status === "CRITICAL_FAINT" ||
      s.status === "PAIN_DISTRESS" ||
      s.status === "SLEEPING_WARNING",
  ).length;

  return (
    <div className="pointer-events-auto flex items-center gap-1.5">
      <button
        onClick={() => {
          if (!running) wardEngine.start();
          wardEngine.setSimRunning(!running);
        }}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-bold shadow-md transition-all active:scale-[0.97] ${
          running
            ? "border-rose-300 bg-rose-600 text-white hover:bg-rose-700"
            : "border-sky-600 bg-sky-600 text-white hover:bg-sky-700"
        }`}
      >
        {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
        {running ? (
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
            Live Surge · {activeAlerts} Alerts
          </>
        ) : compact ? (
          "Live Sim"
        ) : (
          "Run Live Waiting Sim"
        )}
      </button>
      <button
        onClick={() => wardEngine.resetSim()}
        aria-label="Reset waiting room"
        title="Reset waiting room showcase"
        className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-md hover:border-sky-400 hover:text-sky-700"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function summarizeSeatStatus(seat: {
  id: string;
  status: SeatStatus;
  metrics: { headTiltDeg: number; painScore: number };
}) {
  if (seat.status === "CRITICAL_FAINT") {
    return `Faint detected · ${seat.metrics.headTiltDeg.toFixed(0)}° slump`;
  }
  if (seat.status === "PAIN_DISTRESS") {
    return `Pain Alert · ${seat.metrics.painScore}% grimace`;
  }
  if (seat.status === "SLEEPING_WARNING") {
    return `Sleeping check-in · upright`;
  }
  if (seat.status === "DISPATCHED") {
    return `Nurse en route → ER Bay`;
  }
  return `Conscious · vitals stable`;
}

export function TourEventFeed({ onPick }: { onPick: (seatId: string) => void }) {
  const seats = useWardStore((s) => s.seats);
  const events = useWardStore((s) => s.events);

  // Deduplicated live feed synced 1-to-1 with active seat alerts (never duplicates rows or clips awkwardly)
  const items: { key: string; seatId: string; summary: string; severity: "critical" | "warn" | "info" }[] = [];
  const seen = new Set<string>();

  for (const seat of seats) {
    if (
      seat.status === "CRITICAL_FAINT" ||
      seat.status === "PAIN_DISTRESS" ||
      seat.status === "SLEEPING_WARNING" ||
      seat.status === "DISPATCHED"
    ) {
      const key = `${seat.id}:${seat.status}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        key,
        seatId: seat.id,
        summary: summarizeSeatStatus(seat),
        severity:
          seat.status === "CRITICAL_FAINT"
            ? "critical"
            : seat.status === "PAIN_DISTRESS" || seat.status === "SLEEPING_WARNING"
              ? "warn"
              : "info",
      });
    }
  }

  // Fallback to latest deduplicated event if all seats are currently SAFE
  if (items.length === 0) {
    for (const e of events) {
      const key = `${e.seatId}:${e.kind}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        key,
        seatId: e.seatId,
        summary: e.detail.length > 32 ? `${e.detail.slice(0, 31)}…` : e.detail,
        severity:
          e.kind === "CODE_BLUE_FAINT"
            ? "critical"
            : e.kind === "PAIN_ALERT" || e.kind === "SLEEPING_ALERT"
              ? "warn"
              : "info",
      });
      if (items.length >= 3) break;
    }
  }

  const visibleItems = items.slice(0, 3);
  if (!visibleItems.length) return null;

  return (
    <div className="pointer-events-auto w-[274px] rounded-2xl border border-slate-200 bg-white/95 p-2.5 text-[11px] shadow-md">
      <div className="mb-1 flex items-center justify-between px-1 text-[9.5px] font-bold uppercase tracking-[0.12em] text-sky-700">
        <span>Live Waiting Room Feed</span>
        <span className="font-mono text-[9px] text-slate-400">{visibleItems.length} active</span>
      </div>
      <AnimatePresence initial={false}>
        {visibleItems.map((item) => (
          <motion.button
            key={item.key}
            layout
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            onClick={() => onPick(item.seatId)}
            className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-slate-100"
          >
            <span
              className={`shrink-0 font-mono font-bold ${
                item.severity === "critical"
                  ? "text-rose-600"
                  : item.severity === "warn"
                    ? "text-amber-700"
                    : "text-violet-700"
              }`}
            >
              {item.seatId}
            </span>
            <span className="min-w-0 flex-1 whitespace-nowrap text-slate-700">
              {item.summary}
            </span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function SeatInspector({
  seatId,
  onClose,
  dashboardHref,
}: {
  seatId: string;
  onClose: () => void;
  dashboardHref: string;
}) {
  const seat = useWardStore((s) => s.seats.find((x) => x.id === seatId));
  const dispatchNurseToSeat = useWardStore((s) => s.dispatchNurseToSeat);
  const markSeatCheckedSleeping = useWardStore((s) => s.markSeatCheckedSleeping);
  if (!seat) return null;

  const meta = getStatusMeta(seat.status);
  const isCodeBlue = seat.status === "CRITICAL_FAINT";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className={`pointer-events-auto max-h-[72vh] w-full overflow-y-auto rounded-2xl border bg-white/96 p-4 shadow-2xl ${
        isCodeBlue ? "code-blue-pulse border-rose-400" : "border-slate-200"
      }`}
      role="dialog"
      aria-label={`${seat.label} telemetry`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-bold text-slate-900">{seat.label}</span>
            <span className="font-mono text-xs font-semibold text-sky-700">{seat.patientCode}</span>
          </div>
          <span
            className="mt-1 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold"
            style={{
              borderColor: `${meta.hex}45`,
              backgroundColor: `${meta.hex}14`,
              color: meta.hex,
            }}
          >
            {isCodeBlue ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: meta.hex }} />
            )}
            {meta.label}
          </span>
        </div>
        <button
          onClick={onClose}
          aria-label="Close seat details"
          className="grid h-7 w-7 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Live Numeric Biometric KPIs */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
          <div className="flex items-center gap-1 text-slate-500">
            <Eye className="h-3 w-3 text-sky-600" />
            EAR
          </div>
          <div className="font-mono text-sm font-bold text-sky-700">
            {seat.metrics.ear.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
          <div className="flex items-center gap-1 text-slate-500">
            <Activity className="h-3 w-3 text-rose-600" />
            Tilt
          </div>
          <div className="font-mono text-sm font-bold text-slate-900">
            {seat.metrics.headTiltDeg.toFixed(1)}°
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2">
          <div className="flex items-center gap-1 text-slate-500">
            <HeartPulse className="h-3 w-3 text-orange-600" />
            Pain
          </div>
          <div className="font-mono text-sm font-bold text-orange-600">
            {seat.metrics.painScore}%
          </div>
        </div>
      </div>

      <div className="mt-2.5 flex gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-[11.5px] leading-relaxed text-slate-700">
        <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
        <span>{seat.aiTriageNote}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => dispatchNurseToSeat(seat.id, { actor: "frontdesk", escortToDoctor: true })}
          className="btn-danger !py-2 !text-[11px]"
        >
          <Stethoscope className="h-3.5 w-3.5" />
          Dispatch → Doctor
        </button>
        <button
          onClick={() => markSeatCheckedSleeping(seat.id, "frontdesk")}
          className="btn-emerald !py-2 !text-[11px]"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          Mark Checked
        </button>
      </div>

      <Link
        href={dashboardHref}
        className="mt-3 block text-center text-[11px] font-semibold text-sky-700 hover:text-sky-900"
      >
        Open Full Clinical Command Center →
      </Link>
    </motion.div>
  );
}
