"use client";

import { memo } from "react";
import { Activity, TrendingUp } from "lucide-react";
import { useOracleStore } from "@/lib/oracle/useOracleStore";

/**
 * Quiet, accessible seat-specific Oracle entry rendered inside the seat card
 * metadata row. Stops click and keyboard propagation so opening Oracle for a seat
 * NEVER changes useWardStore.selectedSeatId or triggers clinical actions.
 * Never displays a misleading green badge when data is missing.
 */
function OracleSeatGlyph({ seatId }: { seatId: string }) {
  const snap = useOracleStore((s) => s.liveSnapshots[seatId]);
  const openOracle = useOracleStore((s) => s.openOracle);
  if (!snap) return null;

  const hasComparison = snap.overviewState === "comparison_available";
  const isCollecting = snap.overviewState === "collecting";
  const isInterrupted = snap.overviewState === "signal_interrupted";

  const label = hasComparison
    ? "Trend"
    : isInterrupted
      ? "Gap"
      : isCollecting
        ? `${snap.observedValidSeconds}s`
        : "Oracle";

  const toneClass = hasComparison
    ? "border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
    : isInterrupted
      ? "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
      : isCollecting
        ? "border-indigo-200 bg-white text-indigo-700 hover:bg-indigo-50"
        : "border-slate-200 bg-white text-slate-500 hover:border-indigo-300 hover:text-indigo-700";

  return (
    <button
      type="button"
      data-oracle-seat-glyph={seatId}
      aria-label={`Open Oracle trend history for Seat ${seatId} (${snap.overviewState.replace("_", " ")})`}
      title={`Oracle · ${seatId}: ${snap.statusDetail}`}
      onClick={(e) => {
        e.stopPropagation();
        openOracle({ seatId });
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.stopPropagation();
        }
      }}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-600 ${toneClass}`}
    >
      {hasComparison ? (
        <TrendingUp className="h-2.5 w-2.5 shrink-0 text-indigo-600" />
      ) : (
        <Activity className="h-2.5 w-2.5 shrink-0 opacity-75" />
      )}
      <span>{label}</span>
    </button>
  );
}

export default memo(OracleSeatGlyph);
