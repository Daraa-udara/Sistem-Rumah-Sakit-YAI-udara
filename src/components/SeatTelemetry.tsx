"use client";

import { memo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Eye,
  Hand,
  History,
  Smartphone,
  Stethoscope,
  TrendingUp,
} from "lucide-react";
import { sendWardCommand, useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { formatClock } from "@/lib/clinicalMath";
import { getRuntimeSuiteFlags } from "@/lib/suite/featureRegistry";
import { useSuiteWorkspaceStore } from "@/lib/suite/useSuiteWorkspaceStore";
import { resolveExactRewindClip } from "@/lib/suite/incidentLinks";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import GuardianSeatBadge from "@/components/guardian/GuardianSeatBadge";
import type { SeatState } from "@/lib/types";

const SeatCard = memo(function SeatCard({
  seat,
  clock,
  selected,
  onSelect,
  compact = false,
  sosOpenCount = 0,
  sosUrgent = false,
  showGuardianBadge = false,
  showDetailsMenu = false,
  detailsOpen = false,
  onToggleDetails,
}: {
  seat: SeatState;
  clock: number;
  selected: boolean;
  onSelect: (seatId: string) => void;
  compact?: boolean;
  sosOpenCount?: number;
  sosUrgent?: boolean;
  showGuardianBadge?: boolean;
  showDetailsMenu?: boolean;
  detailsOpen?: boolean;
  onToggleDetails?: (seatId: string) => void;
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
        {/* M2 Consolidated Seat Adornment Area (SOS marker -> Guardian signal -> Details ▾; zero nested buttons!) */}
        {(sosOpenCount > 0 || showGuardianBadge || showDetailsMenu) && (
          <div
            className="mt-1.5 flex flex-wrap items-center gap-1"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            {sosOpenCount > 0 && (
              <button
                type="button"
                data-sos-seat-badge={seat.id}
                onClick={() => useSosStaffStore.getState().setDrawerOpen(true)}
                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold transition-colors cursor-pointer ${
                  sosUrgent
                    ? "border-rose-300 bg-rose-100 text-rose-800 hover:bg-rose-200"
                    : "border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100"
                }`}
              >
                <Hand className="h-2.5 w-2.5" />
                <span>
                  Patient request{sosOpenCount > 1 ? ` (${sosOpenCount})` : ""}
                </span>
              </button>
            )}

            {showGuardianBadge && <GuardianSeatBadge seatId={seat.id} />}

            {showDetailsMenu && onToggleDetails && (
              <button
                type="button"
                data-seat-details-trigger={seat.id}
                aria-expanded={detailsOpen}
                onClick={() => onToggleDetails(seat.id)}
                className="ml-auto inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700 cursor-pointer"
              >
                <span>Details</span>
                <ChevronDown className={`h-2.5 w-2.5 transition-transform ${detailsOpen ? "rotate-180" : ""}`} />
              </button>
            )}
          </div>
        )}

        {/* Contextual Non-Nested Tool Links (Rewind exact clip, Guardian signal, Oracle trends) */}
        {detailsOpen && showDetailsMenu && (
          <div
            data-seat-details-popover={seat.id}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            className="mt-1.5 flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-[10px]"
          >
            {(() => {
              const flags = getRuntimeSuiteFlags();
              const exactReplay = resolveExactRewindClip({
                seatId: seat.id,
                onsetWallMs: seat.alertStartedAt,
              });
              return (
                <>
                  {flags.rewind && (
                    <button
                      type="button"
                      disabled={!exactReplay.available}
                      onClick={() => {
                        if (exactReplay.clipId) {
                          useSuiteWorkspaceStore
                            .getState()
                            .openTool("rewind", { seatId: seat.id, clipId: exactReplay.clipId });
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded border border-sky-200 bg-white px-1.5 py-0.5 font-semibold text-sky-800 hover:bg-sky-50 disabled:opacity-45 cursor-pointer"
                    >
                      <History className="h-2.5 w-2.5" />
                      {exactReplay.available ? "Replay incident" : "No clip"}
                    </button>
                  )}
                  {flags.guardian && (
                    <button
                      type="button"
                      onClick={() =>
                        useSuiteWorkspaceStore
                          .getState()
                          .openTool("guardian", { seatId: seat.id, guardianTab: "signal" })
                      }
                      className="inline-flex items-center gap-1 rounded border border-teal-200 bg-white px-1.5 py-0.5 font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer"
                    >
                      <Eye className="h-2.5 w-2.5" />
                      Signal
                    </button>
                  )}
                  {flags.oracle && (
                    <button
                      type="button"
                      onClick={() =>
                        useSuiteWorkspaceStore.getState().openTool("oracle", { seatId: seat.id })
                      }
                      className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-1.5 py-0.5 font-semibold text-indigo-800 hover:bg-indigo-50 cursor-pointer"
                    >
                      <TrendingUp className="h-2.5 w-2.5" />
                      Trends
                    </button>
                  )}
                </>
              );
            })()}
          </div>
        )}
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
  const flags = getRuntimeSuiteFlags();
  const sosEnabled = flags.sos;
  const sosRequests = useSosStaffStore((s) => s.requests);
  const [openDetailsSeatId, setOpenDetailsSeatId] = useState<string | null>(null);
  const showDetailsMenu = flags.rewind || flags.guardian || flags.oracle;

  const alertCount = seats.filter((s) => isAlertStatus(s.status)).length;
  const sosBySeat = new Map<string, { count: number; urgent: boolean }>();
  if (sosEnabled) {
    for (const r of sosRequests) {
      if (r.status === "CLOSED") continue;
      const cur = sosBySeat.get(r.seatId) ?? { count: 0, urgent: false };
      cur.count += 1;
      if (r.urgent) cur.urgent = true;
      sosBySeat.set(r.seatId, cur);
    }
  }

  return (
    <section
      data-live-seat-status="true"
      tabIndex={-1}
      className={isSide ? "panel flex flex-col p-3.5 focus:outline-none lg:h-full" : "panel p-4 focus:outline-none"}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <h2 className="panel-title">Live Seat Status</h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10.5px] font-semibold text-slate-500">
            {alertCount > 0 ? `${alertCount} alert${alertCount > 1 ? "s" : ""} · ` : ""}
            {seats.length} seats
          </span>
        </div>
      </div>

      <div
        className={
          isSide
            ? "grid flex-1 content-start grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:max-h-[680px] lg:grid-cols-2 lg:overflow-y-auto lg:pr-0.5"
            : "grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4"
        }
      >
        {seats.map((seat) => {
          const sosInfo = sosBySeat.get(seat.id);
          return (
            <SeatCard
              key={seat.id}
              seat={seat}
              clock={clock}
              selected={selectedSeatId === seat.id}
              onSelect={selectSeat}
              compact={isSide}
              sosOpenCount={sosInfo?.count ?? 0}
              sosUrgent={sosInfo?.urgent ?? false}
              showGuardianBadge={flags.guardian}
              showDetailsMenu={showDetailsMenu}
              detailsOpen={openDetailsSeatId === seat.id}
              onToggleDetails={(id) =>
                setOpenDetailsSeatId((cur) => (cur === id ? null : id))
              }
            />
          );
        })}
      </div>
    </section>
  );
}

export default memo(SeatTelemetry);
