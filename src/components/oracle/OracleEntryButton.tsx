"use client";

import { memo, useRef } from "react";
import { TrendingUp } from "lucide-react";
import { useOracleStore } from "@/lib/oracle/useOracleStore";

function OracleEntryButton({
  triggerButtonRef,
}: {
  triggerButtonRef?: React.MutableRefObject<HTMLElement | null>;
}) {
  const isOpen = useOracleStore((s) => s.isOpen);
  const mode = useOracleStore((s) => s.mode);
  const liveSnapshots = useOracleStore((s) => s.liveSnapshots);
  const openOracle = useOracleStore((s) => s.openOracle);
  const closeOracle = useOracleStore((s) => s.closeOracle);
  const btnRef = useRef<HTMLButtonElement>(null);

  let activeCount = 0;
  let comparisonCount = 0;
  for (const snap of Object.values(liveSnapshots)) {
    if (snap.overviewState === "comparison_available") {
      comparisonCount += 1;
      activeCount += 1;
    } else if (
      snap.overviewState === "collecting" ||
      snap.overviewState === "signal_interrupted" ||
      snap.overviewState === "paused"
    ) {
      activeCount += 1;
    }
  }

  return (
    <button
      ref={btnRef}
      type="button"
      data-oracle-entry="true"
      aria-expanded={isOpen}
      onClick={() => {
        if (triggerButtonRef) triggerButtonRef.current = btnRef.current;
        if (isOpen) closeOracle();
        else openOracle();
      }}
      title="WatchGuard Oracle — Experimental read-only patient trend intelligence"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 ${
        isOpen
          ? "border-indigo-500 bg-indigo-50 text-indigo-900 shadow-2xs"
          : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
      }`}
    >
      <TrendingUp className="h-3.5 w-3.5 text-indigo-600" />
      <span>Oracle · Trends</span>
      {mode === "example" && isOpen ? (
        <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
          DEMO
        </span>
      ) : comparisonCount > 0 ? (
        <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
          {comparisonCount}
        </span>
      ) : activeCount > 0 ? (
        <span className="rounded-full bg-slate-200 px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-slate-700">
          {activeCount}
        </span>
      ) : null}
    </button>
  );
}

export default memo(OracleEntryButton);
