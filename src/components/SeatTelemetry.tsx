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
import { getStatusMeta, isAlertStatus } from "@/lib/status";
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
  onSelect: (seatId: string) => void;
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
      onClick={() => onSelect(seat.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(seat.id);
        }
      }}
      className={`fade-up relative flex cursor-pointer flex-col justify-between rounded-xl border transition-colors ${
        compact ? "p-2.5" : "p-3"
      } ${
        isCodeBlue
          ? "code-blue-pulse border-rose-400 bg-rose-50/90"
          : isPain
            ? "border-orange-300 bg-orange-50/85"
            : isSleep
              ? "border-amber-300 bg-amber-50/80"
              : selected
                ? "border-sky-500 bg-sky-50/60 ring-1 ring-sky-200"
                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
      }`}
    >
      <div>
        {/* Single-Line Seat Header */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span className="whitespace-nowrap font-display text-xs font-bold text-slate-900">
              {seat.id}
            </span>
            <span className="truncate font-mono text-[10px] text-slate-500">
              {seat.patientCode}
            </span>
          </div>
          <span
            className="chip border !px-1.5 !py-0.5 !text-[8.5px]"
            style={{
              borderColor: `${meta.hex}45`,
              backgroundColor: `${meta.hex}14`,
              color: meta.hex,
            }}
          >
            {isCodeBlue ? (
              <AlertTriangle className="h-2.5 w-2.5 animate-pulse" />
            ) : (
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: meta.hex }}
              />
            )}
            {meta.shortLabel}
          </span>
        </div>

        {/* Clean Inline Biometrics */}
        <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-slate-500">
            EAR{" "}
            <b className={seat.metrics.ear < 0.18 ? "text-amber-700" : "text-sky-700"}>
              {seat.metrics.ear.toFixed(2)}
            </b>
          </span>
          <span className="text-slate-500">
            Tilt{" "}
            <b className={seat.metrics.headTiltDeg >= 28 ? "text-rose-600" : "text-slate-900"}>
              {seat.metrics.headTiltDeg.toFixed(0)}°
            </b>
          </span>
          <span className="text-slate-500">
            Pain{" "}
            <b className={seat.metrics.painScore >= 62 ? "text-orange-600" : "text-emerald-700"}>
              {seat.metrics.painScore}%
            </b>
          </span>
        </div>

        {/* Context Line */}
        <div className="mt-1.5 flex items-center justify-between gap-1.5 text-[10.5px] text-slate-500">
          <span className="truncate">
            {seat.postureContext === "LOOKING_DOWN_PHONE" && seat.status === "SAFE" ? (
              <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                <Smartphone className="h-3 w-3" /> Phone Safe
              </span>
            ) : seat.metrics.eyesClosedSec > 0 ? (
              <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                <Eye className="h-3 w-3" /> {Math.round(seat.metrics.eyesClosedSec)}s closed
              </span>
            ) : (
              seat.chiefComplaint
            )}
          </span>
          {alert && (
            <span className="shrink-0 font-mono font-bold tabular-nums" style={{ color: meta.hex }}>
              {formatClock(elapsedMs)}
            </span>
          )}
        </div>
      </div>

      {/* Show Action Buttons ONLY on Active Alerts (Zero Clutter on Healthy Seats) */}
      {(isCodeBlue || isPain || isSleep) && (
        <div className="mt-2.5 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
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
              className="btn-danger flex-1 !rounded-lg !px-2 !py-1 !text-[10.5px]"
            >
              <Stethoscope className="h-3 w-3" />
              Rush to Doctor
            </button>
          ) : (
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
                className="btn-emerald flex-1 !rounded-lg !px-2 !py-1 !text-[10.5px]"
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
                className="btn-danger !rounded-lg !px-2 !py-1 !text-[10.5px]"
                title="Escalate to Doctor"
              >
                ER
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
});

function SeatTelemetry({ layout = "side" }: { layout?: "side" | "grid" }) {
  const seats = useWardStore((s) => s.seats);
  const clock = useWardStore((s) => s.clock);
  const selectedSeatId = useWardStore((s) => s.selectedSeatId);
  const selectSeat = useWardStore((s) => s.selectSeat);
  const isSide = layout === "side";

  const alertCount = seats.filter((s) => isAlertStatus(s.status)).length;

  return (
    <section className={isSide ? "panel flex flex-col p-3.5 lg:h-full" : "panel p-4"}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <h2 className="panel-title">Live Seat Status</h2>
        </div>
        <span className="font-mono text-[10.5px] font-semibold text-slate-500">
          {alertCount > 0 ? `${alertCount} alert${alertCount > 1 ? "s" : ""} · ` : ""}
          {seats.length} seats
        </span>
      </div>

      <div
        className={
          isSide
            ? "grid flex-1 content-start grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:max-h-[680px] lg:grid-cols-2 lg:overflow-y-auto lg:pr-0.5"
            : "grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4"
        }
      >
        {seats.map((seat) => (
          <SeatCard
            key={seat.id}
            seat={seat}
            clock={clock}
            selected={selectedSeatId === seat.id}
            onSelect={selectSeat}
            compact={isSide}
          />
        ))}
      </div>
    </section>
  );
}

export default memo(SeatTelemetry);
