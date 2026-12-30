"use client";

import React, { Component, memo, useCallback, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Columns2,
  Eye,
  EyeOff,
  History,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { useWardStore } from "@/store/useWardStore";
import { getStatusMeta, isAlertStatus } from "@/lib/status";
import { getSyntheticExample } from "@/lib/rewind/fixtures";
import { alertDisplayLabel } from "@/lib/rewind/recorder";
import {
  deriveWhatChanged,
  evaluateClipAt,
  formatRelativeTime,
} from "@/lib/rewind/timeline";
import {
  getActiveClipFromState,
  useRewindStore,
} from "@/lib/rewind/useRewindStore";
import type { RewindCameraPreset, RewindEvaluatedFrame } from "@/lib/rewind/types";
import RewindStage2DFallback from "./RewindStage2DFallback";
import RewindTimeline from "./RewindTimeline";

const RewindStage3D = dynamic(() => import("./RewindStage3D"), {
  ssr: false,
  loading: () => (
    <div className="grid h-[270px] w-full place-items-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-600 sm:h-[310px]">
      <span className="flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
        Loading reconstructed 3D posture stage…
      </span>
    </div>
  ),
});

class RewindStageBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    // Isolate 3D replay errors so the dashboard and live monitoring are never interrupted
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function MetricRow({
  label,
  hint,
  value,
  tone = "default",
}: {
  label: string;
  hint?: string;
  value: string;
  tone?: "default" | "sky" | "emerald" | "amber" | "orange" | "rose";
}) {
  const toneClass =
    tone === "rose"
      ? "text-rose-700"
      : tone === "orange"
        ? "text-orange-700"
        : tone === "amber"
          ? "text-amber-700"
          : tone === "emerald"
            ? "text-emerald-700"
            : tone === "sky"
              ? "text-sky-700"
              : "text-slate-900";
  return (
    <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 py-1.5 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[11.5px] font-medium text-slate-700">{label}</div>
        {hint && <div className="text-[10px] text-slate-500">{hint}</div>}
      </div>
      <span className={`shrink-0 font-mono text-xs font-bold tabular-nums ${toneClass}`}>
        {value}
      </span>
    </div>
  );
}

function StatusPill({ frame }: { frame: RewindEvaluatedFrame }) {
  if (!frame.reliable) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
        <EyeOff className="h-3 w-3" />
        No reliable observation
      </span>
    );
  }
  const meta = getStatusMeta(frame.status);
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold"
      style={{
        borderColor: `${meta.hex}45`,
        backgroundColor: `${meta.hex}14`,
        color: meta.hex,
      }}
    >
      {frame.status === "CRITICAL_FAINT" ? (
        <AlertTriangle className="h-3 w-3" />
      ) : frame.phoneUseDetected ? (
        <Smartphone className="h-3 w-3" />
      ) : (
        <CheckCircle2 className="h-3 w-3" />
      )}
      {meta.shortLabel}
      {frame.phoneUseDetected && frame.status === "SAFE" ? " · Phone Guard" : ""}
    </span>
  );
}

function RewindWorkspace({
  restoreFocusEl,
}: {
  restoreFocusEl?: React.MutableRefObject<HTMLElement | null>;
}) {
  // Read-only narrow selector for live alert count ONLY — Rewind NEVER writes to useWardStore!
  const liveAlertCount = useWardStore(
    (s) => s.seats.filter((seat) => isAlertStatus(seat.status)).length,
  );

  const isOpen = useRewindStore((s) => s.isOpen);
  const viewMode = useRewindStore((s) => s.viewMode);
  const activeIncidentId = useRewindStore((s) => s.activeIncidentId);
  const activeExampleId = useRewindStore((s) => s.activeExampleId);
  const incidents = useRewindStore((s) => s.incidents);
  const playheadMs = useRewindStore((s) => s.playheadMs);
  const playing = useRewindStore((s) => s.playing);
  const speed = useRewindStore((s) => s.speed);
  const showPoseOverlay = useRewindStore((s) => s.showPoseOverlay);
  const cameraPreset = useRewindStore((s) => s.cameraPreset);
  const returnScrollY = useRewindStore((s) => s.returnScrollY);

  const closePlayer = useRewindStore((s) => s.closePlayer);
  const setPlayheadMs = useRewindStore((s) => s.setPlayheadMs);
  const stepSample = useRewindStore((s) => s.stepSample);
  const jumpToAlert = useRewindStore((s) => s.jumpToAlert);
  const playFromStart = useRewindStore((s) => s.playFromStart);
  const togglePlaying = useRewindStore((s) => s.togglePlaying);
  const setPlaying = useRewindStore((s) => s.setPlaying);
  const setSpeed = useRewindStore((s) => s.setSpeed);
  const setShowPoseOverlay = useRewindStore((s) => s.setShowPoseOverlay);
  const setCameraPreset = useRewindStore((s) => s.setCameraPreset);
  const openCompare = useRewindStore((s) => s.openCompare);
  const openExample = useRewindStore((s) => s.openExample);

  const panelRef = useRef<HTMLElement>(null);

  const activeClip = useMemo(
    () =>
      getActiveClipFromState({
        version: 0,
        incidents,
        activeRecordingCount: 0,
        retainedSampleCount: 0,
        isOpen,
        pickerOpen: false,
        viewMode,
        activeIncidentId,
        activeExampleId,
        playheadMs,
        playing,
        speed,
        showPoseOverlay,
        cameraPreset,
        returnScrollY,
      }),
    [
      incidents,
      isOpen,
      viewMode,
      activeIncidentId,
      activeExampleId,
      playheadMs,
      playing,
      speed,
      showPoseOverlay,
      cameraPreset,
      returnScrollY,
    ],
  );

  const b1CompareClip = useMemo(
    () => (viewMode === "compare" ? getSyntheticExample("b1_example") : null),
    [viewMode],
  );

  // Move keyboard focus gently into the Rewind panel when opened
  useEffect(() => {
    if (!isOpen) return;
    const el = panelRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [isOpen, activeIncidentId, activeExampleId, viewMode]);

  const handleClose = useCallback(() => {
    const savedY = useRewindStore.getState().returnScrollY;
    closePlayer();
    if (typeof window !== "undefined") {
      if (typeof savedY === "number") {
        const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({
          top: savedY,
          behavior: prefersReduced ? "auto" : "smooth",
        });
      }
      window.setTimeout(() => {
        restoreFocusEl?.current?.focus?.();
      }, 40);
    }
  }, [closePlayer, restoreFocusEl]);

  // Deterministic playback clock (strictly paused when not playing -> zero idle loop!)
  useEffect(() => {
    if (!isOpen || !playing || !activeClip) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastCommitTs = lastTs;
    let cursorMs = useRewindStore.getState().playheadMs;

    const step = (now: number) => {
      const dtMs = Math.min(100, Math.max(0, now - lastTs));
      lastTs = now;
      const st = useRewindStore.getState();
      const clip = getActiveClipFromState(st);
      if (!st.playing || !clip) return;

      cursorMs += dtMs * st.speed;
      if (cursorMs >= clip.endRelMs) {
        st.setPlayheadMs(clip.endRelMs);
        st.setPlaying(false);
        return;
      }
      // Commit UI/3D pose updates at ~30 Hz during playback for rock-solid 60+ FPS headroom
      if (now - lastCommitTs >= 32) {
        lastCommitTs = now;
        st.setPlayheadMs(cursorMs);
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isOpen, playing, speed, activeClip?.id]);

  // Scoped keyboard navigation while focused inside the Rewind panel
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      const target = e.target as HTMLElement | null;
      const isSlider = target instanceof HTMLInputElement && target.type === "range";
      const isTextInput =
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement && target.type !== "range");
      if (isTextInput) return;

      if (e.key === "Escape") {
        e.preventDefault();
        handleClose();
        return;
      }
      if (e.key === " " || e.code === "Space") {
        // Don't hijack Space on native buttons (which activate click)
        if (target?.tagName === "BUTTON") return;
        e.preventDefault();
        togglePlaying();
        return;
      }
      if (!isSlider && e.key === "ArrowLeft") {
        e.preventDefault();
        if (e.shiftKey) setPlayheadMs(playheadMs - 500);
        else stepSample(-1);
      } else if (!isSlider && e.key === "ArrowRight") {
        e.preventDefault();
        if (e.shiftKey) setPlayheadMs(playheadMs + 500);
        else stepSample(1);
      }
    },
    [handleClose, togglePlaying, setPlayheadMs, playheadMs, stepSample],
  );

  if (!isOpen) return null;

  // Handle expired / cleared incident gracefully (never silently substitute an example!)
  if (!activeClip) {
    return (
      <section
        ref={panelRef}
        tabIndex={-1}
        aria-label="WatchGuard Rewind incident review"
        onKeyDown={handleKeyDown}
        className="panel border-sky-300 bg-white p-4 shadow-md focus:outline-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
              <History className="h-3 w-3 text-sky-400" />
              REPLAY
            </span>
            <h2 className="font-display text-sm font-bold text-slate-900">
              WatchGuard Rewind · Replay Unavailable
            </h2>
          </div>
          <button type="button" onClick={handleClose} className="btn-ghost !px-3 !py-1.5 !text-xs">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to live
          </button>
        </div>
        <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center">
          <div className="text-xs text-slate-600">
            <div className="font-semibold text-slate-800">
              This recorded incident is no longer in the session buffer.
            </div>
            <p className="mt-1">
              Session replays are held in memory only (max 12 incidents) and clear on reset or when you click Clear replays.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCompare()}
            className="btn-primary shrink-0 !px-3 !py-1.5 !text-xs"
          >
            <Columns2 className="h-3.5 w-3.5" />
            Try synthetic comparison
          </button>
        </div>
      </section>
    );
  }

  const primaryFrame = evaluateClipAt(activeClip, playheadMs);
  const secondaryFrame = b1CompareClip ? evaluateClipAt(b1CompareClip, playheadMs) : undefined;
  const whatChanged = deriveWhatChanged(activeClip, playheadMs);

  const capturedSpanSec = ((activeClip.endRelMs - activeClip.startRelMs) / 1000).toFixed(1);
  const isCompare = viewMode === "compare" && Boolean(b1CompareClip && secondaryFrame);
  const showPoseVisual =
    activeClip.availability === "full_pose" || isCompare;

  return (
    <section
      ref={panelRef}
      tabIndex={-1}
      data-rewind-workspace="open"
      aria-label="WatchGuard Rewind read-only incident replay"
      onKeyDown={handleKeyDown}
      className="panel scroll-mt-16 space-y-3 border-sky-300 bg-white p-3.5 shadow-md focus:outline-none sm:p-4"
    >
      {/* Conspicuous Persistent REPLAY Header Bar (Visible in every state & viewport) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 pb-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider text-white">
              <History className="h-3 w-3 text-sky-400" />
              REPLAY
            </span>
            <h2 className="font-display text-sm font-bold tracking-tight text-slate-900">
              WATCHGUARD REWIND
            </h2>
            <span className="text-slate-300">·</span>
            <span className="font-mono text-xs font-bold text-sky-800">
              {isCompare
                ? "Seat A4 vs Seat B1 · Synthetic Comparison"
                : `${activeClip.seatLabel} · ${activeClip.sourceLabel}`}
            </span>
            {activeClip.isSyntheticExample && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-300 bg-violet-50 px-2 py-0.5 font-mono text-[10px] font-bold text-violet-800">
                <Sparkles className="h-2.5 w-2.5" />
                SYNTHETIC EXAMPLE
              </span>
            )}
            {activeClip.completionState === "collecting" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-800">
                <Clock className="h-2.5 w-2.5" />
                Collecting follow-up
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600">
            {isCompare
              ? "Deterministic synthetic example comparing a Seat A4 syncope slump against normal Seat B1 phone use on a single playhead. B1's 0.0 s reference is not an alert."
              : activeClip.isSyntheticExample
                ? "Reconstructed synthetic example · Read-only approximation from derived telemetry (not CCTV or live patient footage)."
                : `Reconstructed from derived telemetry (${formatRelativeTime(activeClip.startRelMs)} to ${formatRelativeTime(activeClip.endRelMs)}, ${capturedSpanSec}s captured) · Read-only approximation, not CCTV or medical diagnosis.`}
          </p>
        </div>

        {/* Distinct Live Ward Indicator + One-Step Back to Live */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            title="Live ward remains active — click to jump to live monitors"
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono text-[11px] font-bold transition-colors ${
              liveAlertCount > 0
                ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                liveAlertCount > 0 ? "animate-pulse bg-rose-600" : "bg-emerald-500"
              }`}
            />
            <span>Live alerts</span>
            <span
              data-rewind-live-alerts={liveAlertCount}
              className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${
                liveAlertCount > 0 ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"
              }`}
            >
              {liveAlertCount}
            </span>
          </button>

          {!isCompare && (
            <button
              type="button"
              onClick={() => openCompare()}
              className="btn-ghost !min-h-[34px] !border-sky-200 !bg-sky-50 !px-2.5 !py-1 !text-[11px] !text-sky-800 hover:!bg-sky-100"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Compare with phone use
            </button>
          )}
          {isCompare && (
            <button
              type="button"
              onClick={() => openExample("a4_example")}
              className="btn-ghost !min-h-[34px] !px-2.5 !py-1 !text-[11px]"
            >
              Single A4 example
            </button>
          )}

          <button
            type="button"
            onClick={handleClose}
            className="btn-ghost !min-h-[34px] !border-slate-300 !bg-slate-100 !px-3 !py-1 !text-xs font-bold !text-slate-900 hover:!bg-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to live
          </button>
        </div>
      </div>

      {/* Main Content Grid: Reconstructed 3D / 2D Stage (Left) + Readout & What Changed (Right) */}
      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1.45fr)_minmax(290px,1fr)]">
        {/* Left: Avatar Stage + Camera / Overlay Controls */}
        <div className="space-y-2">
          {showPoseVisual ? (
            <>
              <RewindStageBoundary
                fallback={
                  <RewindStage2DFallback
                    mode={isCompare ? "compare" : "single"}
                    primaryLabel={isCompare ? "Seat A4 · Alert example" : activeClip.seatLabel}
                    primarySubtitle={isCompare ? "Syncope slump" : activeClip.sourceLabel}
                    primaryFrame={primaryFrame}
                    secondaryLabel="Seat B1 · Phone example"
                    secondarySubtitle="Safe reference"
                    secondaryFrame={secondaryFrame}
                    showPoseOverlay={showPoseOverlay}
                    reasonNote="3D stage fallback active — timeline and telemetry remain synchronized."
                  />
                }
              >
                <RewindStage3D
                  mode={isCompare ? "compare" : "single"}
                  primarySeatId={activeClip.seatId}
                  primaryLabel={isCompare ? "Seat A4 · Alert example" : activeClip.seatLabel}
                  primarySubtitle={isCompare ? "Syncope slump" : activeClip.sourceLabel}
                  primaryFrame={primaryFrame}
                  secondarySeatId="B1"
                  secondaryLabel="Seat B1 · Phone example"
                  secondarySubtitle="Safe reference"
                  secondaryFrame={secondaryFrame}
                  cameraPreset={cameraPreset}
                  showPoseOverlay={showPoseOverlay}
                />
              </RewindStageBoundary>

              {/* Compact Camera View & Pose Overlay Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div role="group" aria-label="Replay camera angle" className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                  {(
                    [
                      ["three_quarter", "Reset (3/4)"],
                      ["front", "Front"],
                      ["side", "Side"],
                    ] as [RewindCameraPreset, string][]
                  ).map(([preset, label]) => {
                    const active = cameraPreset === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCameraPreset(preset)}
                        aria-pressed={active}
                        className={`min-h-[30px] rounded-lg px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? "bg-white text-sky-700 shadow-2xs"
                            : "text-slate-600 hover:text-slate-900"
                        }`}
                      >
                        {preset === "three_quarter" && <RotateCcw className="mr-1 inline h-3 w-3" />}
                        {label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowPoseOverlay(!showPoseOverlay)}
                  aria-pressed={showPoseOverlay}
                  className={`btn-ghost !min-h-[32px] !px-2.5 !py-1 !text-[11px] ${
                    showPoseOverlay ? "!border-sky-300 !bg-sky-50 !text-sky-800" : ""
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Pose overlay {showPoseOverlay ? "On" : "Off"}
                </button>
              </div>
            </>
          ) : (
            <div className="flex h-[270px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <ShieldAlert className="h-7 w-7 text-slate-400" />
              <div className="mt-2 font-display text-sm font-bold text-slate-800">
                {activeClip.availability === "metrics_only"
                  ? "Metrics-Only Replay"
                  : "Event-Only Timeline"}
              </div>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                {activeClip.availability === "metrics_only"
                  ? "Remote or partial telemetry did not include reliable pose geometry. Synchronized metrics and event markers remain available below without fabricating posture."
                  : "Only discrete status transition events were received for this segment."}
              </p>
            </div>
          )}
        </div>

        {/* Right: Synchronized Playhead Readout & Comparison / What Changed */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          {isCompare && secondaryFrame ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                  Side-by-side at {formatRelativeTime(playheadMs)}
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  Shared playhead
                </span>
              </div>

              {/* Comparison table: A4 Alert vs B1 Phone */}
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white text-[11.5px]">
                <div className="grid grid-cols-[1.1fr_1fr_1fr] border-b border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase text-slate-600">
                  <span>Signal</span>
                  <span className="text-right text-rose-700">A4 Alert</span>
                  <span className="text-right text-emerald-700">B1 Phone</span>
                </div>
                <div className="divide-y divide-slate-100 px-2.5">
                  <div className="grid grid-cols-[1.1fr_1fr_1fr] items-center py-2">
                    <span className="font-medium text-slate-700">Head tilt</span>
                    <span className="text-right font-mono font-bold tabular-nums text-rose-700">
                      {typeof primaryFrame.headTiltDeg === "number"
                        ? `${primaryFrame.headTiltDeg.toFixed(1)}°`
                        : "—"}
                    </span>
                    <span className="text-right font-mono font-bold tabular-nums text-emerald-700">
                      {typeof secondaryFrame.headTiltDeg === "number"
                        ? `${secondaryFrame.headTiltDeg.toFixed(1)}°`
                        : "—"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1.1fr_1fr_1fr] items-center py-2">
                    <div>
                      <div className="font-medium text-slate-700">Eye aspect ratio</div>
                      <div className="text-[9.5px] text-slate-500">Lid openness (&lt;0.18 closed)</div>
                    </div>
                    <span className="text-right font-mono font-bold tabular-nums text-sky-700">
                      {typeof primaryFrame.ear === "number" ? primaryFrame.ear.toFixed(2) : "—"}
                    </span>
                    <span className="text-right font-mono font-bold tabular-nums text-emerald-700">
                      {typeof secondaryFrame.ear === "number" ? secondaryFrame.ear.toFixed(2) : "—"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1.1fr_1fr_1fr] items-center py-2">
                    <span className="font-medium text-slate-700">Eyes closed</span>
                    <span className="text-right font-mono font-bold tabular-nums text-amber-700">
                      {typeof primaryFrame.eyesClosedSec === "number"
                        ? `${primaryFrame.eyesClosedSec.toFixed(1)}s`
                        : "—"}
                    </span>
                    <span className="text-right font-mono font-bold tabular-nums text-slate-700">
                      {typeof secondaryFrame.eyesClosedSec === "number"
                        ? `${secondaryFrame.eyesClosedSec.toFixed(1)}s`
                        : "—"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1.1fr_1fr_1fr] items-center py-2">
                    <span className="font-medium text-slate-700">Recorded status</span>
                    <span className="text-right font-mono text-[10.5px] font-bold text-rose-700">
                      {getStatusMeta(primaryFrame.status).shortLabel}
                    </span>
                    <span className="text-right font-mono text-[10.5px] font-bold text-emerald-700">
                      {getStatusMeta(secondaryFrame.status).shortLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Plain explanation of the distinction */}
              <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 text-[11px] leading-relaxed text-slate-700">
                <div className="mb-1 flex items-center gap-1.5 font-bold text-sky-900">
                  <Info className="h-3.5 w-3.5 text-sky-600" />
                  Why A4 alerts while B1 stays Safe
                </div>
                <p>
                  At <span className="font-mono font-semibold">0.0 s</span>, A4 combines sustained closed eyes (
                  <span className="font-mono font-semibold">EAR 0.09</span>) with a{" "}
                  <span className="font-mono font-semibold">36.4°</span> lateral head slump. B1 pitches forward to read a phone while keeping eyes open (
                  <span className="font-mono font-semibold">EAR 0.28</span>) and lateral tilt low (
                  <span className="font-mono font-semibold">9.1°</span>) — classified as safe phone use.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                  At the playhead · {formatRelativeTime(playheadMs)}
                </span>
                <StatusPill frame={primaryFrame} />
              </div>

              <div className="rounded-lg border border-slate-200 bg-white px-3 py-1">
                <MetricRow
                  label="Head tilt"
                  hint={
                    primaryFrame.poseFidelity === "measured_signed"
                      ? "Signed cervical roll"
                      : "Unsigned lateral tilt"
                  }
                  value={
                    primaryFrame.reliable && typeof primaryFrame.headTiltDeg === "number"
                      ? `${primaryFrame.headTiltDeg.toFixed(1)}°`
                      : "Not recorded"
                  }
                  tone={
                    primaryFrame.reliable && (primaryFrame.headTiltDeg ?? 0) >= 28
                      ? "rose"
                      : "default"
                  }
                />
                <MetricRow
                  label="Eye aspect ratio"
                  hint="Eye openness ratio (< 0.18 indicates closed eyes)"
                  value={
                    primaryFrame.reliable && typeof primaryFrame.ear === "number"
                      ? primaryFrame.ear.toFixed(2)
                      : "Not recorded"
                  }
                  tone={
                    primaryFrame.reliable && (primaryFrame.ear ?? 1) < 0.18 ? "amber" : "sky"
                  }
                />
                <MetricRow
                  label="Eyes closed"
                  value={
                    primaryFrame.reliable && typeof primaryFrame.eyesClosedSec === "number"
                      ? `${primaryFrame.eyesClosedSec.toFixed(1)} s`
                      : "Not recorded"
                  }
                  tone={
                    primaryFrame.reliable && (primaryFrame.eyesClosedSec ?? 0) >= 2
                      ? "amber"
                      : "default"
                  }
                />
                {primaryFrame.reliable && typeof primaryFrame.painScore === "number" && (
                  <MetricRow
                    label="Pain grimace index"
                    value={`${Math.round(primaryFrame.painScore)}%`}
                    tone={primaryFrame.painScore >= 62 ? "orange" : "emerald"}
                  />
                )}
                <MetricRow
                  label={activeClip.isReferenceFixture ? "Reference point" : "Recorded alert"}
                  value={
                    activeClip.isReferenceFixture
                      ? `${activeClip.seatId} · Safe reference`
                      : `${activeClip.seatId} · ${alertDisplayLabel(activeClip.alertStatus)}`
                  }
                  tone={activeClip.isReferenceFixture ? "emerald" : "rose"}
                />
              </div>

              {/* Compact What changed? readout derived strictly from captured observations */}
              <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  <Activity className="h-3 w-3 text-sky-600" />
                  What changed?
                </div>
                {whatChanged.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Scrub toward 0.0 s to inspect recorded changes relative to the captured baseline.
                  </p>
                ) : (
                  <ul className="space-y-1 text-[11px]">
                    {whatChanged.map((item) => (
                      <li key={item.id} className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-700">{item.label}</span>
                        <span
                          className={`text-right font-mono text-[10.5px] ${
                            item.tone === "critical"
                              ? "font-bold text-rose-700"
                              : item.tone === "warning"
                                ? "font-semibold text-amber-800"
                                : item.tone === "safe"
                                  ? "font-semibold text-emerald-700"
                                  : "text-slate-600"
                          }`}
                        >
                          {item.detail}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {/* Read-only provenance footer */}
          <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[10.5px] text-slate-500">
            Read-only telemetry replay · Session memory only · Playback cannot trigger alerts, audio, or nurse dispatch.
          </div>
        </div>
      </div>

      {/* Synchronized Timeline & Transport Controls */}
      <RewindTimeline
        clip={activeClip}
        compareClip={b1CompareClip}
        playheadMs={playheadMs}
        playing={playing}
        speed={speed}
        onSeek={setPlayheadMs}
        onStep={stepSample}
        onTogglePlay={togglePlaying}
        onPlayFromStart={playFromStart}
        onJumpToAlert={jumpToAlert}
        onSpeedChange={setSpeed}
      />
    </section>
  );
}

export default memo(RewindWorkspace);
