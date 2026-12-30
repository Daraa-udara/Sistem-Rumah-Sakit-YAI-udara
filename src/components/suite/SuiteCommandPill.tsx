"use client";

import React from "react";
import { ShieldAlert } from "lucide-react";
import { isSuiteFeatureEnabled } from "@/lib/suite/featureRegistry";
import { useSuiteWorkspaceStore } from "@/lib/suite/useSuiteWorkspaceStore";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";

/**
 * Independent, always-reachable Emergency Command entry button (M2).
 * Separate from Patient Requests (Silent SOS) with its own count, label, and empty state.
 */
export default function SuiteCommandPill() {
  const enabled = isSuiteFeatureEnabled("emergency");
  const activeTool = useSuiteWorkspaceStore((s) => s.activeTool);
  const openTool = useSuiteWorkspaceStore((s) => s.openTool);
  const closeTool = useSuiteWorkspaceStore((s) => s.closeTool);

  const liveEpisodes = useEmergencyStore((s) => s.live.episodes);
  if (!enabled) return null;

  const activeCodeBlueCount = Object.values(liveEpisodes).filter(
    (ep) => ep.phase === "critical_active",
  ).length;
  const isOpen = activeTool === "emergency";

  return (
    <button
      type="button"
      data-suite-command-entry="true"
      aria-pressed={isOpen}
      onClick={() => (isOpen ? closeTool() : openTool("emergency"))}
      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
        isOpen
          ? "border-rose-600 bg-rose-600 text-white shadow-xs"
          : activeCodeBlueCount > 0
            ? "border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
            : "border-slate-200 bg-white text-slate-700 hover:border-rose-200 hover:bg-rose-50/60"
      }`}
    >
      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
      <span>Command</span>
      <span
        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none tabular-nums ${
          isOpen
            ? "bg-white/20 text-white"
            : activeCodeBlueCount > 0
              ? "bg-rose-600 text-white"
              : "bg-slate-100 text-slate-600"
        }`}
      >
        {activeCodeBlueCount}
      </span>
    </button>
  );
}
