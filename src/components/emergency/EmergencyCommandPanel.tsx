"use client";

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  Focus,
  History,
  MapPin,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Route,
  ShieldAlert,
  Stethoscope,
  TrendingUp,
} from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { isRewindEnabled } from "@/lib/rewind/config";
import { useRewindStore } from "@/lib/rewind/useRewindStore";
import { isGuardianVisionEnabled } from "@/lib/guardian/config";
import { useGuardianStore } from "@/lib/guardian/useGuardianStore";
import { isOracleEnabled } from "@/lib/oracle/config";
import { useOracleStore } from "@/lib/oracle/useOracleStore";
import { isSilentSosEnabled } from "@/lib/sos/config";
import { useSosStaffStore } from "@/lib/sos/useSosStaffStore";
import { EMERGENCY_CONFIG } from "@/lib/emergency/config";
import { computeEmergencyNurseRoute } from "@/lib/emergency/routes";
import {
  computeEpisodeTimers,
  formatElapsedClock,
} from "@/lib/emergency/reducer";
import {
  selectActiveEmergencyContext,
  useEmergencyStore,
} from "@/lib/emergency/useEmergencyStore";
import EmergencyLocatorSVG from "./EmergencyLocatorSVG";

function formatWallTime(wallMs: number | null): string {
  if (!wallMs) return "Unknown";
  const d = new Date(wallMs);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
}

function EmergencyCommandPanel({
  restoreFocusEl,
}: {
  restoreFocusEl?: React.MutableRefObject<HTMLElement | null>;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const pointerDownTokenRef = useRef<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [showOverviewList, setShowOverviewList] = useState(false);
  const [mobileDetailsOpen, setMobileDetailsOpen] = useState(false);
  const [lastDispatchFeedback, setLastDispatchFeedback] = useState<string | null>(null);

  // Read-only ward slices (Emergency Command NEVER calls selectSeat or setSource!)
  const wardSource = useWardStore((s) => s.source);
  const wardSelectedSeatId = useWardStore((s) => s.selectedSeatId);
  const simClock = useWardStore((s) => s.clock);
  const simRunning = useWardStore((s) => s.sim.running);
  const codeBlueSlaSec = useWardStore((s) => s.settings.codeBlueSlaSec);

  // Optional independent cross-feature integrations
  const rewindAvailable = isRewindEnabled();
  const rewindIncidents = useRewindStore((s) => (rewindAvailable ? s.incidents : []));
  const guardianAvailable = isGuardianVisionEnabled();
  const oracleAvailable = isOracleEnabled();
  const sosAvailable = isSilentSosEnabled();
  const sosRequests = useSosStaffStore((s) => s.requests);

  const live = useEmergencyStore((s) => s.live);
  const demo = useEmergencyStore((s) => s.demo);
  const routePreviewSeatId = useEmergencyStore((s) => s.routePreviewSeatId);
  const showReturnLeg = useEmergencyStore((s) => s.showReturnLeg);
  const isActiveWardOwner = useEmergencyStore((s) => s.isActiveWardOwner);
  const savedCameraView = useEmergencyStore((s) => s.savedCameraView);
  const clockTick = useEmergencyStore((s) => s.clockTick);

  const minimizeCommandPanel = useEmergencyStore((s) => s.minimizeCommandPanel);
  const returnToDashboard = useEmergencyStore((s) => s.returnToDashboard);
  const focusEpisode = useEmergencyStore((s) => s.focusEpisode);
  const acknowledgeFocusedOrToken = useEmergencyStore((s) => s.acknowledgeFocusedOrToken);
  const dispatchForEpisodeToken = useEmergencyStore((s) => s.dispatchForEpisodeToken);
  const requestCameraFocusSeat = useEmergencyStore((s) => s.requestCameraFocusSeat);
  const requestCameraOverview = useEmergencyStore((s) => s.requestCameraOverview);
  const requestCameraRestore = useEmergencyStore((s) => s.requestCameraRestore);
  const setRoutePreviewSeat = useEmergencyStore((s) => s.setRoutePreviewSeat);
  const setShowReturnLeg = useEmergencyStore((s) => s.setShowReturnLeg);

  const startTwoEmergencyDemo = useEmergencyStore((s) => s.startTwoEmergencyDemo);
  const pauseDemo = useEmergencyStore((s) => s.pauseDemo);
  const resumeDemo = useEmergencyStore((s) => s.resumeDemo);
  const restartDemo = useEmergencyStore((s) => s.restartDemo);
  const exitDemo = useEmergencyStore((s) => s.exitDemo);
  const stepDemoTick = useEmergencyStore((s) => s.stepDemoTick);
  const focusDemoToken = useEmergencyStore((s) => s.focusDemoToken);
  const acknowledgeDemoToken = useEmergencyStore((s) => s.acknowledgeDemoToken);
  const simulateDemoDispatchToken = useEmergencyStore((s) => s.simulateDemoDispatchToken);
  const tickSharedClock = useEmergencyStore((s) => s.tickSharedClock);

  const isExpanded = demo.active || live.viewMode === "expanded";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Single shared 10 Hz timer for visible elapsed labels + smooth demo clock progression
  useEffect(() => {
    if (!isExpanded) return;
    let lastMs = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(250, Math.max(0, now - lastMs));
      lastMs = now;
      const cur = useEmergencyStore.getState();
      if (cur.demo.active && cur.demo.playing) {
        cur.stepDemoTick(dt);
      } else {
        cur.tickSharedClock();
      }
    }, EMERGENCY_CONFIG.timerRefreshMs);
    return () => window.clearInterval(id);
  }, [isExpanded, stepDemoTick, tickSharedClock]);

  const ctx = useMemo(
    () =>
      selectActiveEmergencyContext({
        live,
        demo,
        routePreviewSeatId,
        showReturnLeg,
        cameraCommand: null,
        savedCameraView,
        userOverrodeCamera: false,
        isActiveWardOwner,
        clockTick,
      }),
    [live, demo, routePreviewSeatId, showReturnLeg, savedCameraView, isActiveWardOwner, clockTick],
  );

  const handleEscape = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key !== "Escape") return;
      // Yield to any open modal dialog
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      e.preventDefault();
      if (demo.active) {
        exitDemo();
      } else {
        minimizeCommandPanel();
      }
      window.setTimeout(() => restoreFocusEl?.current?.focus?.(), 30);
    },
    [demo.active, exitDemo, minimizeCommandPanel, restoreFocusEl],
  );

  // Matching real Rewind incident for focused real episode (never synthetic)
  const matchingRewindId = useMemo(() => {
    if (!rewindAvailable || ctx.isDemo || !ctx.focusedEpisode) return null;
    const ep = ctx.focusedEpisode;
    const hit = rewindIncidents.find(
      (inc) =>
        inc.source !== "SYNTHETIC_EXAMPLE" &&
        inc.seatId === ep.seatId &&
        (ep.triggerEventId
          ? inc.markers.some((m) => m.correlatedEventId === ep.triggerEventId)
          : true),
    );
    return hit?.id ?? null;
  }, [rewindAvailable, ctx.isDemo, ctx.focusedEpisode, rewindIncidents]);

  void clockTick;
  if (!isExpanded) return null;

  const focused = ctx.focusedEpisode;
  const criticalEpisodes = ctx.episodes.filter((e) => e.phase === "critical_active");
  const dispatchedEpisodes = ctx.episodes.filter((e) => e.phase === "dispatched");
  const nextUndispatched = criticalEpisodes.find(
    (e) => e.episodeToken !== focused?.episodeToken,
  );
  const nowMono = ctx.isDemo
    ? demo.timeMs
    : typeof performance !== "undefined"
      ? performance.now()
      : Date.now();

  const focusedTimers = focused
    ? computeEpisodeTimers(focused, nowMono, simClock, simRunning)
    : null;
  const focusedRoute = focused ? computeEmergencyNurseRoute(focused.seatId) : null;
  const is3DMode = wardSource === "scene3d";

  // Check if the real ward has pre-existing alerts while Demo is active
  const realCriticalCount = live.episodes.filter((e) => e.phase === "critical_active").length;

  const handleDispatchActivate = () => {
    if (!focused) return;
    // Pointer-down token safety check: if target changed between pointer-down and click, cancel!
    if (
      pointerDownTokenRef.current !== null &&
      pointerDownTokenRef.current !== focused.episodeToken
    ) {
      pointerDownTokenRef.current = null;
      setLastDispatchFeedback("Cancelled: focused episode changed during press.");
      return;
    }
    pointerDownTokenRef.current = null;
    setLastDispatchFeedback(null);

    if (ctx.isDemo) {
      simulateDemoDispatchToken(focused.episodeToken);
    } else {
      const res = dispatchForEpisodeToken(focused.episodeToken, focused.seatId);
      if (!res.ok && res.reason) {
        setLastDispatchFeedback(res.reason);
      }
    }
  };

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      data-emergency-workspace="expanded"
      data-emergency-mode={ctx.isDemo ? "demo" : "live"}
      aria-label="WatchGuard Emergency Command Mode"
      onKeyDown={handleEscape}
      className="panel scroll-mt-16 space-y-3 border-rose-300 bg-white p-3.5 shadow-md focus:outline-none sm:p-4"
    >
      {/* Screen-reader live region announcing each genuinely NEW critical incident ONCE (never per tick!) */}
      <div className="sr-only" role="status" aria-live="assertive" aria-atomic="true">
        {live.lastAnnouncement?.text ?? ""}
      </div>

      {/* Persistent Demo Safety Banner */}
      {ctx.isDemo && (
        <div
          data-emergency-demo-banner="true"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-extrabold uppercase text-slate-950">
              DEMO · No staff will be contacted
            </span>
            <span className="font-mono text-[11px] text-slate-200 tabular-nums">
              Demo clock: {formatElapsedClock(demo.timeMs, true)}
            </span>
            {demo.cueMessage && (
              <span className="text-[11px] text-sky-200">{demo.cueMessage}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => (demo.playing ? pauseDemo() : resumeDemo())}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25"
            >
              {demo.playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {demo.playing ? "Pause" : "Resume"}
            </button>
            <button
              type="button"
              onClick={restartDemo}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/20"
            >
              <RotateCcw className="h-3 w-3" />
              Restart
            </button>
            <button
              type="button"
              onClick={exitDemo}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/25 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/15"
            >
              Exit demo
            </button>
          </div>
        </div>
      )}

      {/* Keep pre-existing REAL alerts visibly separate and reachable during Demo */}
      {ctx.isDemo && realCriticalCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] text-rose-800">
          <span className="font-semibold">
            Live ward currently has {realCriticalCount} separate real Code Blue alert
            {realCriticalCount === 1 ? "" : "s"} (unaffected by this demo).
          </span>
          <button
            type="button"
            onClick={exitDemo}
            className="font-bold underline hover:text-rose-950"
          >
            Switch to live ward
          </button>
        </div>
      )}

      {/* Crisp Rose Command Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-100 pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
            <ShieldAlert className="h-3.5 w-3.5" />
            Emergency Command
          </span>
          {ctx.isDemo && (
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-700">
              SIMULATION
            </span>
          )}
          <span className="font-mono text-xs font-bold tabular-nums text-rose-700">
            {criticalEpisodes.length} Code Blue
          </span>
          {dispatchedEpisodes.length > 0 && (
            <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 font-mono text-[10px] font-bold text-violet-800">
              {dispatchedEpisodes.length} Dispatched
            </span>
          )}
          {!ctx.isDemo && live.otherAlerts.length > 0 && (
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-800">
              {live.otherAlerts.length} other alert{live.otherAlerts.length === 1 ? "" : "s"} (Pain/Sleep)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!ctx.isDemo && (
            <button
              type="button"
              onClick={() => startTwoEmergencyDemo(true)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
            >
              <Play className="h-3 w-3" />
              Try two emergencies
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowOverviewList((v) => !v);
              if (is3DMode) requestCameraOverview(reducedMotion);
            }}
            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
              showOverviewList
                ? "border-slate-800 bg-slate-800 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Overview
          </button>
          {criticalEpisodes.length === 0 ? (
            <button
              type="button"
              onClick={returnToDashboard}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-[11px] font-bold text-white hover:bg-slate-800"
            >
              Back to dashboard
            </button>
          ) : (
            <button
              type="button"
              onClick={minimizeCommandPanel}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-slate-300"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              Minimize
            </button>
          )}
        </div>
      </div>

      {/* Stable Incident Selector Chip Strip (Undispatched Critical First, Dispatched Second) */}
      {ctx.episodes.length > 0 && (
        <div
          role="tablist"
          aria-label="Active emergency incidents"
          className="flex flex-wrap items-center gap-1.5"
        >
          {ctx.episodes.map((ep) => {
            const isFocused = ep.episodeToken === focused?.episodeToken;
            const t = computeEpisodeTimers(ep, nowMono, simClock, simRunning);
            const clockStr =
              ep.phase === "dispatched" && t.timeToDispatchMs !== null
                ? formatElapsedClock(t.timeToDispatchMs, t.supportsTenths)
                : formatElapsedClock(t.alertAgeMs, t.supportsTenths);
            const isCrit = ep.phase === "critical_active";
            const isDisp = ep.phase === "dispatched";
            const isDone = ep.phase === "task_completed";

            return (
              <button
                key={ep.episodeToken}
                type="button"
                role="tab"
                aria-selected={isFocused}
                data-emergency-chip={ep.seatId}
                onClick={() =>
                  ctx.isDemo
                    ? focusDemoToken(ep.episodeToken)
                    : focusEpisode(ep.episodeToken)
                }
                className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-2.5 py-1 text-left font-mono text-[11px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-rose-600 ${
                  isFocused
                    ? isCrit
                      ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                      : isDisp
                        ? "border-violet-600 bg-violet-600 text-white shadow-xs"
                        : "border-slate-800 bg-slate-800 text-white shadow-xs"
                    : isCrit
                      ? "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100"
                      : isDisp
                        ? "border-violet-200 bg-violet-50 text-violet-900 hover:bg-violet-100"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span>{ep.seatId}</span>
                <span className="tabular-nums opacity-95">{clockStr}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] uppercase ${
                    isFocused
                      ? "bg-white/20 text-white"
                      : ep.unread
                        ? "bg-rose-600 text-white"
                        : isDisp
                          ? "bg-violet-200 text-violet-900"
                          : isDone
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-white text-slate-600"
                  }`}
                >
                  {isFocused
                    ? "Focused"
                    : ep.unread
                      ? "New"
                      : isDisp
                        ? "Dispatched"
                        : isDone
                          ? "Completed"
                          : "Ended"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Multi-Incident Overview Drawer (optional structured list across all active & follow-up seats) */}
      {showOverviewList && ctx.episodes.length > 0 && (
        <div
          data-emergency-overview="open"
          className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
        >
          <div className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
            All Active &amp; Follow-Up Incidents ({ctx.episodes.length})
          </div>
          <table className="w-full text-left font-mono text-[11px] tabular-nums">
            <thead className="border-b border-slate-200 text-[9.5px] uppercase text-slate-500">
              <tr>
                <th className="px-2 py-1">Seat</th>
                <th className="px-2 py-1">State</th>
                <th className="px-2 py-1">Alert timer</th>
                <th className="px-2 py-1">To dispatch</th>
                <th className="px-2 py-1">Assignment</th>
                <th className="px-2 py-1">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ctx.episodes.map((ep) => {
                const t = computeEpisodeTimers(ep, nowMono, simClock, simRunning);
                return (
                  <tr key={ep.episodeToken}>
                    <td className="px-2 py-1.5 font-bold text-slate-900">
                      {ep.seatId} {ep.patientCode ? `(${ep.patientCode})` : ""}
                    </td>
                    <td className="px-2 py-1.5">
                      {ep.phase === "critical_active"
                        ? "Code Blue"
                        : ep.phase === "dispatched"
                          ? "Dispatched"
                          : ep.phase === "task_completed"
                            ? "Task completed"
                            : "No longer flagged"}
                    </td>
                    <td className="px-2 py-1.5">
                      {formatElapsedClock(t.alertAgeMs, t.supportsTenths)}
                    </td>
                    <td className="px-2 py-1.5">
                      {t.timeToDispatchMs !== null
                        ? formatElapsedClock(t.timeToDispatchMs, t.supportsTenths)
                        : "Pending"}
                    </td>
                    <td className="px-2 py-1.5">
                      {ep.assignedNurseName ?? "No dispatch recorded"}
                    </td>
                    <td className="px-2 py-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          ctx.isDemo
                            ? focusDemoToken(ep.episodeToken)
                            : focusEpisode(ep.episodeToken)
                        }
                        className="font-bold text-sky-700 hover:underline"
                      >
                        Focus {ep.seatId}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Empty State when no Code Blue incident exists */}
      {!focused ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
          <div className="space-y-1 text-xs text-slate-700">
            <div className="font-display text-sm font-bold text-slate-900">
              No active Code Blue incidents
            </div>
            <p className="text-[11.5px] text-slate-600">
              Emergency Command Mode opens automatically on a genuinely new Code Blue transition. Use the isolated two-emergency example to inspect dual timers, focus safety, and modeled aisle routing without affecting live ward state.
            </p>
          </div>
          <button
            type="button"
            onClick={() => startTwoEmergencyDemo(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-rose-700"
          >
            <Play className="h-3.5 w-3.5" />
            Try two emergencies
          </button>
        </div>
      ) : (
        /* Main Responsive Command Grid: Stationary Focused Card + SVG Locator (mobile stacks Card above Map!) */
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
          {/* LEFT / TOP ON MOBILE: Stationary Focused Seat Response Card */}
          <div
            data-emergency-focused-seat={focused.seatId}
            className={`order-1 flex flex-col justify-between space-y-3 rounded-xl border p-3.5 lg:order-2 ${
              focused.phase === "critical_active"
                ? "border-rose-300 bg-rose-50/40"
                : focused.phase === "dispatched"
                  ? "border-violet-300 bg-violet-50/40"
                  : "border-slate-200 bg-slate-50/50"
            }`}
          >
            <div className="space-y-3">
              {/* Identity + Independent Clock */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-white ${
                        focused.phase === "critical_active"
                          ? "bg-rose-600"
                          : focused.phase === "dispatched"
                            ? "bg-violet-600"
                            : focused.phase === "task_completed"
                              ? "bg-emerald-600"
                              : "bg-slate-600"
                      }`}
                    >
                      {focused.phase === "critical_active"
                        ? `CODE BLUE · ${focused.seatId}`
                        : focused.phase === "dispatched"
                          ? `DISPATCHED · ${focused.seatId}`
                          : focused.phase === "task_completed"
                            ? `TASK COMPLETED · ${focused.seatId}`
                            : `NO LONGER FLAGGED · ${focused.seatId}`}
                    </span>
                    <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-600">
                      {focused.sourceLabel}
                    </span>
                    {!ctx.isDemo && wardSelectedSeatId !== focused.seatId && (
                      <span className="rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[9.5px] text-sky-800">
                        Selected seat: {wardSelectedSeatId}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs font-bold text-slate-900">
                    {focused.patientCode ?? "Unassigned code"} · {focused.zoneLabel}
                  </div>
                  <div className="text-[10.5px] text-slate-500">
                    Ward status: <strong className="text-slate-700">{focused.currentWardStatus}</strong> · Alert time:{" "}
                    {formatWallTime(focused.onsetWallMs)} (seat binding does not verify identity)
                  </div>
                  {sosAvailable &&
                    !ctx.isDemo &&
                    sosRequests.some((r) => r.status !== "CLOSED" && r.seatId === focused.seatId) && (
                      <div
                        data-emergency-concurrent-sos={focused.seatId}
                        className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-teal-300 bg-teal-50 px-2 py-0.5 text-[10.5px] font-bold text-teal-900"
                      >
                        Concurrent Patient Button Request on {focused.seatId} (tracked separately from clinical dispatch)
                      </div>
                    )}
                </div>

                {/* Primary Elapsed Clock (distinct from recorded store response) */}
                <div className="text-right font-mono tabular-nums">
                  <div className="text-[9.5px] font-bold uppercase text-slate-500">
                    {focused.phase === "dispatched" ? "Time to dispatch" : focusedTimers?.clockLabel}
                  </div>
                  <div
                    data-emergency-focused-timer="true"
                    className={`text-xl font-extrabold leading-tight ${
                      focused.phase === "critical_active" ? "text-rose-700" : "text-violet-800"
                    }`}
                  >
                    {focused.phase === "dispatched" && focusedTimers?.timeToDispatchMs !== null
                      ? formatElapsedClock(focusedTimers?.timeToDispatchMs ?? null, focusedTimers?.supportsTenths)
                      : formatElapsedClock(focusedTimers?.alertAgeMs ?? null, focusedTimers?.supportsTenths)}
                  </div>
                  {focused.phase === "dispatched" &&
                    focusedTimers &&
                    focusedTimers.timeSinceDispatchMs !== null && (
                      <div className="text-[10px] text-slate-600">
                        Since dispatch:{" "}
                        {formatElapsedClock(
                          focusedTimers.timeSinceDispatchMs,
                          focusedTimers.supportsTenths,
                        )}
                      </div>
                    )}
                  <div className="text-[9.5px] text-slate-400">
                    App target: ≤ {codeBlueSlaSec}s
                  </div>
                </div>
              </div>

              {/* Deliberate Primary Actions (44px+ touch targets, immutable token bound) */}
              <div className="space-y-2">
                {focused.phase === "critical_active" ? (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      data-emergency-ack-btn={focused.seatId}
                      disabled={focused.acknowledgedLocally}
                      onClick={() =>
                        ctx.isDemo
                          ? acknowledgeDemoToken(focused.episodeToken)
                          : acknowledgeFocusedOrToken(focused.episodeToken, simClock)
                      }
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                        focused.acknowledgedLocally
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50"
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      {focused.acknowledgedLocally
                        ? `Acknowledged here`
                        : `Acknowledge ${focused.seatId}`}
                    </button>

                    <button
                      type="button"
                      data-emergency-dispatch-btn={focused.seatId}
                      disabled={
                        focused.dispatchTxState === "sending" ||
                        (!ctx.isDemo && !isActiveWardOwner)
                      }
                      onPointerDown={() => {
                        pointerDownTokenRef.current = focused.episodeToken;
                      }}
                      onClick={handleDispatchActivate}
                      className="inline-flex min-h-[44px] flex-1 flex-col items-center justify-center rounded-xl bg-rose-600 px-4 py-2 text-white shadow-sm transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                    >
                      <span className="flex items-center gap-1.5 text-xs font-extrabold">
                        <Stethoscope className="h-4 w-4 shrink-0" />
                        {focused.dispatchTxState === "sending"
                          ? `Sending for ${focused.seatId}…`
                          : ctx.isDemo
                            ? `Simulate dispatch to ${focused.seatId}`
                            : `Dispatch nurse to ${focused.seatId}`}
                      </span>
                      <span className="text-[10px] font-medium text-rose-100">
                        Escort to Doctor Bay
                      </span>
                    </button>
                  </div>
                ) : focused.phase === "dispatched" ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-white px-3 py-2.5">
                    <div className="text-xs">
                      <div className="font-bold text-violet-900">
                        {ctx.isDemo ? "Simulated dispatch recorded" : "Dispatch recorded"} ·{" "}
                        {focused.assignedNurseIsFallback
                          ? "Roster fallback (named assignment unverified)"
                          : focused.assignedNurseName ?? "No named nurse recorded"}
                      </div>
                      <div className="font-mono text-[10.5px] text-slate-600 tabular-nums">
                        Elapsed to dispatch:{" "}
                        {formatElapsedClock(focused.alertToDispatchMs, true)}
                        {focused.recordedStoreResponseSec !== null
                          ? ` · Recorded response: ${focused.recordedStoreResponseSec}s`
                          : ""}
                        {focused.linkedTaskId ? ` · Task ${focused.linkedTaskId}` : ""}
                      </div>
                    </div>
                    {nextUndispatched && (
                      <button
                        type="button"
                        data-emergency-open-next={nextUndispatched.seatId}
                        onClick={() =>
                          ctx.isDemo
                            ? focusDemoToken(nextUndispatched.episodeToken)
                            : focusEpisode(nextUndispatched.episodeToken)
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-rose-700"
                      >
                        <span>Open {nextUndispatched.seatId}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                    <strong className="text-slate-900">
                      {focused.phase === "task_completed"
                        ? "Linked task marked completed."
                        : "No longer flagged · No dispatch recorded."}
                    </strong>{" "}
                    {focused.phase === "ceased_unverified"
                      ? "Dispatch action retired; visual status change alone does not confirm staff response or patient recovery."
                      : "Historical timeline remains readable below."}
                  </div>
                )}

                {!ctx.isDemo && !isActiveWardOwner && focused.phase === "critical_active" && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                    Passive dashboard tab (read-only). Dispatch actions must be triggered on the active ward owner tab.
                  </div>
                )}
                {(focused.dispatchError || lastDispatchFeedback) && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                    {focused.dispatchError ?? lastDispatchFeedback}
                  </div>
                )}
              </div>

              {/* At-Alert vs Latest Observations (expandable on small phones to keep action above fold) */}
              <div>
                <button
                  type="button"
                  onClick={() => setMobileDetailsOpen((v) => !v)}
                  className="mb-1.5 inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-slate-600 sm:hidden"
                >
                  {mobileDetailsOpen ? "Hide observations" : "Show observations & trigger"}
                </button>
                <div className={`${mobileDetailsOpen ? "block" : "hidden"} space-y-2 sm:block`}>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <div className="font-mono text-[9.5px] font-bold uppercase text-slate-500">
                        At alert
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-1 font-mono tabular-nums text-slate-800">
                        <span>
                          Roll:{" "}
                          <strong>
                            {focused.atAlertMetrics.headTiltDeg !== null
                              ? `${focused.atAlertMetrics.headTiltDeg.toFixed(1)}°`
                              : "N/A"}
                          </strong>
                        </span>
                        <span>
                          EAR:{" "}
                          <strong>
                            {focused.atAlertMetrics.ear !== null
                              ? focused.atAlertMetrics.ear.toFixed(2)
                              : "N/A"}
                          </strong>
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <div className="font-mono text-[9.5px] font-bold uppercase text-slate-500">
                        Latest
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-1 font-mono tabular-nums text-slate-800">
                        <span>
                          Roll:{" "}
                          <strong>
                            {focused.latestMetrics.headTiltDeg !== null
                              ? `${focused.latestMetrics.headTiltDeg.toFixed(1)}°`
                              : "Unavailable"}
                          </strong>
                        </span>
                        <span>
                          EAR:{" "}
                          <strong>
                            {focused.latestMetrics.ear !== null
                              ? focused.latestMetrics.ear.toFixed(2)
                              : "Unavailable"}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700">
                    <span className="font-mono text-[9.5px] font-bold uppercase text-slate-500">
                      Trigger:{" "}
                    </span>
                    {focused.triggerDetail}
                  </div>
                </div>
              </div>
            </div>

            {/* Camera, Route & Optional Cross-Feature Links Footer */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/80 pt-2">
              <div className="flex flex-wrap items-center gap-1">
                {is3DMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => requestCameraFocusSeat(focused.seatId, reducedMotion)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700"
                    >
                      <Focus className="h-3 w-3 text-sky-600" />
                      Focus {focused.seatId}
                    </button>
                    <button
                      type="button"
                      onClick={() => requestCameraOverview(reducedMotion)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700"
                    >
                      <MapPin className="h-3 w-3 text-sky-600" />
                      Show room
                    </button>
                    {savedCameraView && (
                      <button
                        type="button"
                        onClick={() => requestCameraRestore(reducedMotion)}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-600 hover:border-slate-300"
                      >
                        Restore view
                      </button>
                    )}
                  </>
                )}
                {focused.phase === "critical_active" && (
                  <button
                    type="button"
                    onClick={() =>
                      setRoutePreviewSeat(
                        routePreviewSeatId === focused.seatId ? null : focused.seatId,
                      )
                    }
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-bold ${
                      routePreviewSeatId === focused.seatId
                        ? "border-sky-500 bg-sky-50 text-sky-800"
                        : "border-slate-200 bg-white text-slate-700 hover:border-sky-400"
                    }`}
                  >
                    <Route className="h-3 w-3" />
                    {routePreviewSeatId === focused.seatId ? "Hide route preview" : "Show route"}
                  </button>
                )}
                {focused.phase === "dispatched" && (
                  <button
                    type="button"
                    onClick={() => setShowReturnLeg(!showReturnLeg)}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2 py-1 text-[10.5px] font-semibold ${
                      showReturnLeg
                        ? "border-rose-300 bg-rose-50 text-rose-800"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <Route className="h-3 w-3" />
                    {showReturnLeg ? "ER return leg on" : "Show ER return leg"}
                  </button>
                )}
              </div>

              {/* Deliberate optional links to Rewind, Guardian Vision & Oracle (only when installed) */}
              {!ctx.isDemo && (
                <div className="flex flex-wrap items-center gap-1">
                  {matchingRewindId && (
                    <button
                      type="button"
                      onClick={() => useRewindStore.getState().openIncident(matchingRewindId)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800 hover:bg-sky-100"
                    >
                      <History className="h-3 w-3" />
                      Rewind
                    </button>
                  )}
                  {guardianAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        useGuardianStore
                          .getState()
                          .openInspector({ tab: "signal", seatId: focused.seatId })
                      }
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800 hover:bg-teal-100"
                    >
                      <Eye className="h-3 w-3" />
                      Guardian
                    </button>
                  )}
                  {oracleAvailable && (
                    <button
                      type="button"
                      onClick={() =>
                        useOracleStore.getState().openOracle({ seatId: focused.seatId })
                      }
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-800 hover:bg-indigo-100"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Oracle
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT / BOTTOM ON MOBILE: WebGL-Free SVG Room Locator & Modeled Route */}
          <div className="order-2 space-y-2 lg:order-1">
            <EmergencyLocatorSVG
              episodes={ctx.episodes}
              focusedSeatId={focused.seatId}
              routePreviewSeatId={routePreviewSeatId}
              showReturnLeg={showReturnLeg}
              isDemo={ctx.isDemo}
              onFocusSeat={(seatId) => {
                const ep = ctx.episodes.find((e) => e.seatId === seatId);
                if (!ep) return;
                if (ctx.isDemo) focusDemoToken(ep.episodeToken);
                else focusEpisode(ep.episodeToken);
              }}
            />
            {focusedRoute && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-600 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Activity className="h-3 w-3 text-violet-600" />
                  Modeled route length ({focused.seatId}):{" "}
                  <strong className="text-slate-900">
                    {focusedRoute.outboundLengthUnits.toFixed(2)} units
                  </strong>
                  {showReturnLeg ? ` · Return to ER: ${focusedRoute.fullLengthUnits.toFixed(2)} units` : ""}
                </span>
                <span>Assignment: {focused.assignedNurseName ?? "No dispatch recorded"}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Compact Factual Progress Timeline */}
      {focused && (
        <div
          data-emergency-timeline="true"
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2 font-mono text-[10.5px] text-slate-600 tabular-nums"
        >
          <span className="inline-flex items-center gap-1 font-bold uppercase text-slate-500">
            <Clock className="h-3 w-3" />
            Timeline:
          </span>
          {focused.milestones.map((ms) => (
            <span key={ms.id} className="inline-flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  ms.kind === "dispatch_recorded"
                    ? "bg-violet-600"
                    : ms.kind === "task_completed"
                      ? "bg-emerald-600"
                      : ms.kind === "acknowledged_here"
                        ? "bg-sky-600"
                        : "bg-rose-600"
                }`}
              />
              <span className="font-semibold text-slate-800">{ms.label}</span>
              <span className="text-slate-500">
                {ms.timestampUnknown
                  ? "(time unknown)"
                  : ms.elapsedMs !== null
                    ? formatElapsedClock(ms.elapsedMs, true)
                    : formatWallTime(ms.wallMs)}
              </span>
            </span>
          ))}
          {!focused.acknowledgedLocally && focused.phase === "critical_active" && (
            <span className="text-slate-400">· Acknowledgement pending</span>
          )}
          {focused.phase === "critical_active" && (
            <span className="text-slate-400">· Dispatch pending</span>
          )}
        </div>
      )}
    </section>
  );
}

export default memo(EmergencyCommandPanel);
