"use client";

import { memo, useEffect } from "react";
import { AlertTriangle, ArrowUpRight, Play } from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { EMERGENCY_CONFIG } from "@/lib/emergency/config";
import { computeEpisodeTimers, formatElapsedClock } from "@/lib/emergency/reducer";
import { useEmergencyStore } from "@/lib/emergency/useEmergencyStore";

/**
 * Persistent compact bar below the sticky header when:
 * - Emergency Command Mode is minimized with active/dispatched incidents, OR
 * - Auto-expansion was deferred (e.g. open modal or active text input), OR
 * - Pre-existing Code Blue alerts exist on initial dashboard load / refresh.
 *
 * Minimizing NEVER acknowledges, dispatches, silences, clears, or resolves an alert.
 */
function EmergencyMinimizedBar() {
  const live = useEmergencyStore((s) => s.live);
  const demoActive = useEmergencyStore((s) => s.demo.active);
  const clockTick = useEmergencyStore((s) => s.clockTick);
  const tickSharedClock = useEmergencyStore((s) => s.tickSharedClock);
  const openCommandPanel = useEmergencyStore((s) => s.openCommandPanel);
  const startTwoEmergencyDemo = useEmergencyStore((s) => s.startTwoEmergencyDemo);

  const simClock = useWardStore((s) => s.clock);
  const simRunning = useWardStore((s) => s.sim.running);

  const criticalEpisodes = live.episodes.filter((e) => e.phase === "critical_active");
  const dispatchedCount = live.episodes.filter((e) => e.phase === "dispatched").length;
  const focused =
    live.episodes.find((e) => e.episodeToken === live.focusedEpisodeToken) ??
    criticalEpisodes[0] ??
    live.episodes[0] ??
    null;

  const shouldShow =
    !demoActive &&
    live.viewMode !== "expanded" &&
    (live.viewMode === "minimized" ||
      live.expansionDeferred ||
      criticalEpisodes.length > 0);

  // Lightweight shared 10 Hz timer ONLY while bar is visible with an active timed episode
  useEffect(() => {
    if (!shouldShow || !focused || focused.clockBasis === "restored_unknown") return;
    const id = window.setInterval(tickSharedClock, EMERGENCY_CONFIG.timerRefreshMs);
    return () => window.clearInterval(id);
  }, [shouldShow, focused, tickSharedClock]);

  void clockTick;
  if (!shouldShow || !focused) return null;

  const nowMono = typeof performance !== "undefined" ? performance.now() : Date.now();
  const timers = computeEpisodeTimers(focused, nowMono, simClock, simRunning);
  const elapsedText =
    timers.alertAgeMs !== null
      ? formatElapsedClock(timers.alertAgeMs, timers.supportsTenths)
      : "Start time unknown";

  const isMinimized = live.viewMode === "minimized";

  return (
    <div
      data-emergency-minimized-bar="true"
      role="region"
      aria-label="Active Emergency Command status bar"
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50/95 px-3 py-2 text-xs shadow-xs"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-white">
          <AlertTriangle className="h-3 w-3" />
          {live.expansionDeferred
            ? "New Code Blue (deferred)"
            : isMinimized
              ? "Command Minimized"
              : "Existing Code Blue"}
        </span>
        <span className="font-display font-bold text-slate-900">
          {focused.seatLabel}
          {focused.patientCode ? ` · ${focused.patientCode}` : ""}
        </span>
        <span className="font-mono text-[11px] font-bold tabular-nums text-rose-700">
          {timers.clockLabel}: {elapsedText}
        </span>
        <span className="font-mono text-[10.5px] text-slate-600">
          {criticalEpisodes.length} undispatched
          {dispatchedCount > 0 ? ` · ${dispatchedCount} dispatched` : ""}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={openCommandPanel}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-rose-700"
        >
          <span>{isMinimized ? "Return to command" : `Go to ${focused.seatId}`}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => startTwoEmergencyDemo(true)}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-sky-400 hover:text-sky-700"
        >
          <Play className="h-3 w-3 text-sky-600" />
          Try two emergencies
        </button>
      </div>
    </div>
  );
}

export default memo(EmergencyMinimizedBar);
