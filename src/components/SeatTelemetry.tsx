"use client";

import { memo } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Smartphone,
  Stethoscope,
} from "lucide-react";
import { sendWardCommand, useWardStore } from "@/store/useWardStore";
import { STATUS_META, getStatusMeta, isAlertStatus } from "@/lib/status";
import { formatClock } from "@/lib/clinicalMath";
import type { SeatState } from "@/lib/types";

const SeatCard = memo(function SeatCard({
  seat,
  clock,
  selected,
  onSelect,
  compact = false,
}: {
  seat: SeatState;
  clock: number;
  selected: boolean;
  onSelect: () => void;
  compact?: boolean;
}) {
  const meta = getStatusMeta(seat.status);
  const isCodeBlue = seat.status === "CRITICAL_FAINT";
  const isPain = seat.status === "PAIN_DISTRESS";
  const isSleep = seat.status === "SLEEPING_WARNING";
  const alert = isAlertStatus(seat.status);
  const elapsedMs = seat.alertStartedAt
    ? Math.max(0, clock - seat.alertStartedAt)
    : Math.max(0, clock - seat.statusSince);

  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`fade-up relative flex cursor-pointer flex-col justify-between rounded-xl border transition-all ${
        compact ? "p-2.5" : "p-3"
      } ${
        isCodeBlue
          ? "code-blue-pulse border-[#FF0055] bg-[#2D0518]/80"
          : isPain
            ? "neon-sweep-border border-[#FF5E00]/75 bg-[#2A1105]/75"
            : isSleep
              ? "border-[#FFB800]/65 bg-[#261B04]/70"
              : selected
                ? "border-[#00F0FF] bg-[#071830]/90 shadow-[0_0_20px_rgba(0,240,255,0.22)]"
                : "border-cyan-400/20 bg-[#060C1C]/85 hover:border-cyan-400/50"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5">
            <span className="font-display text-xs font-bold text-white">{seat.label}</span>
            <span className="font-mono text-[9.5px] text-slate-400">{seat.patientCode}</span>
          </div>
          <span
            className="chip border !px-1.5 !py-0.5 !text-[8.5px]"
            style={{
              borderColor: `${meta.hex}75`,
              backgroundColor: `${meta.hex}22`,
              color: meta.hex,
            }}
          >
            {isCodeBlue ? (
              <AlertTriangle className="h-2.5 w-2.5 animate-pulse" />
            ) : (
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: meta.hex, boxShadow: `0 0 6px ${meta.hex}` }}
              />
            )}
            {meta.shortLabel}
          </span>
        </div>

        {/* Glowing Numeric Clinical KPIs */}
        <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg border border-cyan-400/12 bg-[#030712]/80 px-2 py-1.5 font-mono text-[10px]">
          <div>
            <div className="text-[8.5px] text-slate-500">EAR</div>
            <div
              className={`font-bold ${
                seat.metrics.ear < 0.18 ? "text-[#FFB800]" : "text-[#00F0FF]"
              }`}
            >
              {seat.metrics.ear.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-[8.5px] text-slate-500">TILT</div>
            <div
              className={`font-bold ${
                seat.metrics.headTiltDeg >= 28 ? "text-[#FF0055]" : "text-white"
              }`}
            >
              {seat.metrics.headTiltDeg.toFixed(0)}°
            </div>
          </div>
          <div>
            <div className="text-[8.5px] text-slate-500">PAIN</div>
            <div
              className={`font-bold ${
                seat.metrics.painScore >= 62 ? "text-[#FF5E00]" : "text-[#00FF9D]"
              }`}
            >
              {seat.metrics.painScore}%
            </div>
          </div>
        </div>

        {/* Context & Timer Line */}
        <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-slate-400">
          <span className="truncate">
            Zone {seat.zone} ·{" "}
            {seat.postureContext === "LOOKING_DOWN_PHONE" && seat.status === "SAFE" ? (
              <span className="inline-flex items-center gap-0.5 text-[#00F0FF]">
                <Smartphone className="h-2.5 w-2.5" /> Phone Safe
              </span>
            ) : seat.metrics.eyesClosedSec > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-[#FFB800]">
                <Eye className="h-2.5 w-2.5" /> {Math.round(seat.metrics.eyesClosedSec)}s closed
              </span>
            ) : (
              seat.chiefComplaint
            )}
          </span>
          {alert && (
            <span className="shrink-0 font-mono font-bold" style={{ color: meta.hex }}>
              {formatClock(elapsedMs)}
            </span>
          )}
        </div>
      </div>

      {/* Quick Frontdesk Action Buttons */}
      <div className="mt-2 flex gap-1" onClick={(e) => e.stopPropagation()}>
        {isCodeBlue || isPain ? (
          <button
            onClick={() =>
              sendWardCommand({
                kind: "scenario",
                seatId: seat.id,
                event: "dispatch_nurse",
                actor: "frontdesk",
              })
            }
            className="btn-danger flex-1 !rounded-lg !px-2 !py-1 !text-[10px]"
          >
            <Stethoscope className="h-3 w-3" />
            Rush to Doctor
          </button>
        ) : isSleep ? (
          <>
            <button
              onClick={() =>
                sendWardCommand({
                  kind: "scenario",
                  seatId: seat.id,
                  event: "mark_checked",
                  actor: "frontdesk",
                })
              }
              className="btn-emerald flex-1 !rounded-lg !px-2 !py-1 !text-[10px]"
            >
              <CheckCircle2 className="h-3 w-3" />
              Mark Checked
            </button>
            <button
              onClick={() =>
                sendWardCommand({
                  kind: "scenario",
                  seatId: seat.id,
                  event: "dispatch_nurse",
                  actor: "frontdesk",
                })
              }
              className="btn-danger !rounded-lg !px-2 !py-1 !text-[10px]"
              title="Escalate to Doctor"
            >
              ER
            </button>
          </>
        ) : (
          <button
            onClick={() =>
              sendWardCommand({
                kind: "scenario",
                seatId: seat.id,
                event: "trigger_faint",
                actor: "frontdesk",
              })
            }
            className="w-full rounded-lg border border-cyan-400/20 bg-[#040914] py-1 text-[10px] font-semibold text-slate-300 transition-colors hover:border-[#FF0055]/60 hover:bg-[#FF0055]/15 hover:text-[#FF85AE]"
          >
            Test Code Blue
          </button>
        )}
      </div>
    </div>
  );
});

export default function SeatTelemetry({ layout = "side" }: { layout?: "side" | "grid" }) {
  const seats = useWardStore((s) => s.seats);
  const clock = useWardStore((s) => s.clock);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const isSide = layout === "side";

  return (
    <section className={isSide ? "panel flex flex-col p-3.5 sm:p-4 lg:h-full" : "panel p-4"}>
      <div className="mb-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#00FF9D] shadow-[0_0_8px_#00FF9D]" />
            <h2 className="panel-title">Live Seat Telemetry</h2>
          </div>
          <span className="chip border border-cyan-400/25 bg-[#050B18] font-mono text-cyan-200">
            {seats.length} seats
          </span>
        </div>

        <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[9.5px] font-semibold text-slate-400">
          {(["SAFE", "SLEEPING_WARNING", "PAIN_DISTRESS", "CRITICAL_FAINT", "DISPATCHED"] as const).map(
            (st) => (
              <span key={st} className="flex items-center gap-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: STATUS_META[st].hex,
                    boxShadow: `0 0 6px ${STATUS_META[st].hex}`,
                  }}
                />
                {STATUS_META[st].shortLabel}
              </span>
            ),
          )}
        </div>
      </div>

      <div
        className={
          isSide
            ? "grid flex-1 content-start grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:max-h-[780px] lg:grid-cols-2 lg:overflow-y-auto lg:pr-0.5"
            : "grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4"
        }
      >
        {seats.map((seat) => (
          <SeatCard
            key={seat.id}
            seat={seat}
            clock={clock}
            selected={selectedSeatId === seat.id}
            onSelect={() => selectSeat(seat.id)}
            compact={isSide}
          />
        ))}
      </div>
    </section>
  );
}
