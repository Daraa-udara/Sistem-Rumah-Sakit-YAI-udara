"use client";

import { memo, useCallback, useMemo } from "react";
import {
  AlertTriangle,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { REWIND_CONFIG } from "@/lib/rewind/config";
import { formatRelativeTime } from "@/lib/rewind/timeline";
import type { RewindIncident, RewindSpeed } from "@/lib/rewind/types";

interface ChartPoint {
  relMs: number;
  secLabel: string;
  headTiltDeg: number | null;
  ear: number | null;
  painScore: number | null;
  compareTiltDeg?: number | null;
  compareEar?: number | null;
}

const SPEEDS: RewindSpeed[] = [0.25, 0.5, 1];

function buildChartSeries(
  clip: RewindIncident,
  compareClip?: RewindIncident | null,
): ChartPoint[] {
  const samples = clip.samples;
  if (samples.length === 0) return [];

  const maxVisual = 160;
  const stride = Math.max(1, Math.floor(samples.length / maxVisual));
  const out: ChartPoint[] = [];

  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i];
    const prev = i > 0 ? samples[i - 1] : null;
    const isBoundary =
      i === 0 ||
      i === samples.length - 1 ||
      s.relMs === 0 ||
      (prev !== null && (prev.status !== s.status || prev.valid !== s.valid));

    if (prev && s.relMs - prev.relMs > REWIND_CONFIG.staleGapThresholdMs) {
      const midMs = Math.round((prev.relMs + s.relMs) / 2);
      out.push({
        relMs: midMs,
        secLabel: formatRelativeTime(midMs),
        headTiltDeg: null,
        ear: null,
        painScore: null,
      });
    }

    if (!isBoundary && i % stride !== 0) continue;

    let compareTiltDeg: number | null | undefined;
    let compareEar: number | null | undefined;
    if (compareClip) {
      const match =
        compareClip.samples[i] && compareClip.samples[i].relMs === s.relMs
          ? compareClip.samples[i]
          : compareClip.samples.find((cs) => Math.abs(cs.relMs - s.relMs) <= 100);
      if (match && match.valid) {
        compareTiltDeg = match.headTiltDeg ?? null;
        compareEar = match.ear ?? null;
      } else {
        compareTiltDeg = null;
        compareEar = null;
      }
    }

    out.push({
      relMs: s.relMs,
      secLabel: formatRelativeTime(s.relMs),
      headTiltDeg: s.valid && typeof s.headTiltDeg === "number" ? s.headTiltDeg : null,
      ear: s.valid && typeof s.ear === "number" ? s.ear : null,
      painScore: s.valid && typeof s.painScore === "number" ? s.painScore : null,
      ...(compareClip ? { compareTiltDeg, compareEar } : {}),
    });
  }

  return out;
}

/**
 * Memoized static Recharts chart layer.
 * Never subscribes to playheadMs so active 60 FPS playback does ZERO SVG DOM reconciliation!
 */
const StaticTraceChart = memo(function StaticTraceChart({
  data,
  minMs,
  maxMs,
  yDomain,
  dataKey,
  name,
  stroke,
  stepMode,
  compareKey,
  compareName,
  onSeek,
}: {
  data: ChartPoint[];
  minMs: number;
  maxMs: number;
  yDomain: [number, number];
  dataKey: "headTiltDeg" | "ear" | "painScore";
  name: string;
  stroke: string;
  stepMode: boolean;
  compareKey?: "compareTiltDeg" | "compareEar";
  compareName?: string;
  onSeek: (relMs: number) => void;
}) {
  const handleChartClick = useCallback(
    (state: { activeLabel?: string | number } | null) => {
      if (!state || state.activeLabel === undefined) return;
      const ms = Number(state.activeLabel);
      if (Number.isFinite(ms)) onSeek(ms);
    },
    [onSeek],
  );

  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart
        data={data}
        onClick={handleChartClick}
        margin={{ top: 4, right: 6, left: -24, bottom: 0 }}
      >
        <CartesianGrid stroke="#E2E8F0" vertical={false} />
        <XAxis
          dataKey="relMs"
          type="number"
          domain={[minMs, maxMs]}
          tickFormatter={(v) => `${Math.round(Number(v) / 1000)}s`}
          tick={{ fill: "#64748B", fontSize: 9.5 }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          domain={yDomain}
          tick={{ fill: "#64748B", fontSize: 9.5 }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          labelFormatter={(v) => formatRelativeTime(Number(v))}
          contentStyle={{
            background: "#FFFFFF",
            border: "1px solid #CBD5E1",
            borderRadius: 8,
            fontSize: 11,
          }}
        />
        <ReferenceLine x={0} stroke="#E11D48" strokeDasharray="3 3" strokeWidth={1.5} />
        <Line
          type={stepMode ? "stepAfter" : "monotone"}
          dataKey={dataKey}
          name={name}
          stroke={stroke}
          strokeWidth={2}
          dot={false}
          connectNulls={false}
          isAnimationActive={false}
        />
        {compareKey && (
          <Line
            type="monotone"
            dataKey={compareKey}
            name={compareName}
            stroke="#059669"
            strokeWidth={2}
            dot={false}
            connectNulls={false}
            isAnimationActive={false}
          />
        )}
      </LineChart>
    </ResponsiveContainer>
  );
});

/** Pure CSS playhead cursor hairline overlaid on top of the plot area (0ms SVG cost!). */
function PlayheadCursorOverlay({ ratio }: { ratio: number }) {
  // Aligns with Recharts plot margins (left ~36px after -24 margin + 60 default YAxis, right ~6px)
  const pct = Math.max(0, Math.min(1, ratio));
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-5 top-1 left-[36px] right-[6px] overflow-hidden"
    >
      <div
        className="absolute bottom-0 top-0 w-[2px] bg-sky-600/90"
        style={{ left: `${(pct * 100).toFixed(2)}%` }}
      />
    </div>
  );
}

export interface RewindTimelineProps {
  clip: RewindIncident;
  compareClip?: RewindIncident | null;
  playheadMs: number;
  playing: boolean;
  speed: RewindSpeed;
  onSeek: (relMs: number) => void;
  onStep: (dir: -1 | 1) => void;
  onTogglePlay: () => void;
  onPlayFromStart: () => void;
  onJumpToAlert: () => void;
  onSpeedChange: (speed: RewindSpeed) => void;
}

function RewindTimeline({
  clip,
  compareClip = null,
  playheadMs,
  playing,
  speed,
  onSeek,
  onStep,
  onTogglePlay,
  onPlayFromStart,
  onJumpToAlert,
  onSpeedChange,
}: RewindTimelineProps) {
  const chartData = useMemo(() => buildChartSeries(clip, compareClip), [clip, compareClip]);
  const hasPainSignal = useMemo(
    () =>
      !compareClip &&
      (clip.alertStatus === "PAIN_DISTRESS" ||
        clip.samples.some((s) => s.valid && typeof s.painScore === "number" && s.painScore >= 35)),
    [clip, compareClip],
  );

  const minMs = clip.startRelMs;
  const maxMs = Math.max(clip.endRelMs, minMs + 100);
  const clampedPlayhead = Math.max(minMs, Math.min(maxMs, playheadMs));
  const cursorRatio = (clampedPlayhead - minMs) / Math.max(1, maxMs - minMs);
  const triggerLabel = clip.isReferenceFixture ? "0 Reference" : "0 Alert";

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/75 p-3">
      {/* Synchronized Head Tilt & Eye Openness Traces */}
      <div className={`grid gap-2.5 ${hasPainSignal ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {/* Head Tilt Trace */}
        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
          <div className="mb-1 flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-600">
              Head Tilt (°)
            </span>
            {compareClip ? (
              <span className="flex items-center gap-2 font-mono text-[10px]">
                <span className="text-rose-600">■ A4</span>
                <span className="text-emerald-600">■ B1</span>
              </span>
            ) : (
              <span className="font-mono text-[10px] text-slate-500">
                {clip.ruleSnapshot ? `Threshold ≥ ${clip.ruleSnapshot.headTiltFaintDeg}°` : "Captured trace"}
              </span>
            )}
          </div>
          <div className="relative h-[84px] w-full min-w-0">
            <StaticTraceChart
              data={chartData}
              minMs={minMs}
              maxMs={maxMs}
              yDomain={[0, 48]}
              dataKey="headTiltDeg"
              name={compareClip ? "A4 Tilt (°)" : "Head tilt (°)"}
              stroke="#E11D48"
              stepMode={clip.isStepTransition}
              compareKey={compareClip ? "compareTiltDeg" : undefined}
              compareName="B1 Tilt (°)"
              onSeek={onSeek}
            />
            <PlayheadCursorOverlay ratio={cursorRatio} />
          </div>
        </div>

        {/* Eye Aspect Ratio (Eye Openness) Trace */}
        <div className="rounded-lg border border-slate-200 bg-white p-2.5">
          <div className="mb-1 flex items-center justify-between text-[10.5px]">
            <span className="font-bold uppercase tracking-wider text-slate-600">
              Eye Openness (EAR)
            </span>
            {compareClip ? (
              <span className="flex items-center gap-2 font-mono text-[10px]">
                <span className="text-sky-600">■ A4</span>
                <span className="text-emerald-600">■ B1</span>
              </span>
            ) : (
              <span className="font-mono text-[10px] text-slate-500">
                {clip.ruleSnapshot ? `Closed < ${clip.ruleSnapshot.earClosedThreshold.toFixed(2)}` : "Eye aspect ratio"}
              </span>
            )}
          </div>
          <div className="relative h-[84px] w-full min-w-0">
            <StaticTraceChart
              data={chartData}
              minMs={minMs}
              maxMs={maxMs}
              yDomain={[0, 0.4]}
              dataKey="ear"
              name={compareClip ? "A4 EAR" : "Eye aspect ratio"}
              stroke="#0284C7"
              stepMode={clip.isStepTransition}
              compareKey={compareClip ? "compareEar" : undefined}
              compareName="B1 EAR"
              onSeek={onSeek}
            />
            <PlayheadCursorOverlay ratio={cursorRatio} />
          </div>
        </div>

        {/* Optional Pain Trace when available & relevant */}
        {hasPainSignal && (
          <div className="rounded-lg border border-slate-200 bg-white p-2.5">
            <div className="mb-1 flex items-center justify-between text-[10.5px]">
              <span className="font-bold uppercase tracking-wider text-slate-600">
                Pain Grimace (%)
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                {clip.ruleSnapshot ? `Threshold ≥ ${clip.ruleSnapshot.painThreshold}%` : "Captured trace"}
              </span>
            </div>
            <div className="relative h-[84px] w-full min-w-0">
              <StaticTraceChart
                data={chartData}
                minMs={minMs}
                maxMs={maxMs}
                yDomain={[0, 100]}
                dataKey="painScore"
                name="Pain (%)"
                stroke="#EA580C"
                stepMode={clip.isStepTransition}
                onSeek={onSeek}
              />
              <PlayheadCursorOverlay ratio={cursorRatio} />
            </div>
          </div>
        )}
      </div>

      {/* Scrubbing Slider + Recorded Event Markers */}
      <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-slate-500">{formatRelativeTime(minMs)}</span>
          <span className="rounded-md bg-sky-50 px-2 py-0.5 font-bold text-sky-800">
            Playhead {formatRelativeTime(clampedPlayhead)}
          </span>
          <span className="text-slate-500">{formatRelativeTime(clip.endRelMs)}</span>
        </div>

        <div className="relative py-1">
          <input
            type="range"
            aria-label="Replay timeline position"
            aria-valuemin={minMs}
            aria-valuemax={maxMs}
            aria-valuenow={clampedPlayhead}
            aria-valuetext={formatRelativeTime(clampedPlayhead)}
            min={minMs}
            max={maxMs}
            step={50}
            value={clampedPlayhead}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="h-2.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          />
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {clip.markers.map((mk) => (
              <button
                key={mk.id}
                type="button"
                onClick={() => onSeek(mk.relMs)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  mk.kind === "ALERT_TRIGGER" || mk.kind === "ESCALATION"
                    ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    : mk.kind === "NURSE_DISPATCHED"
                      ? "border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100"
                      : mk.kind === "WELLNESS_CHECKED" || mk.kind === "RESOLVED_SAFE" || mk.kind === "REFERENCE_POINT"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {mk.kind === "ALERT_TRIGGER" && <AlertTriangle className="h-2.5 w-2.5" />}
                <span>{formatRelativeTime(mk.relMs)}</span>
                <span className="font-sans">{mk.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onPlayFromStart}
            className="btn-ghost !min-h-[38px] !px-2.5 !py-1.5 !text-[11.5px]"
            title="Play from start of captured window"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Play from start</span>
          </button>

          <button
            type="button"
            onClick={() => onStep(-1)}
            aria-label="Step to previous recorded sample"
            className="btn-ghost !min-h-[38px] !px-2.5 !py-1.5 !text-[11.5px]"
          >
            <SkipBack className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Step back</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playing ? "Pause replay" : "Play replay"}
            className="btn-primary !min-h-[38px] !px-3.5 !py-1.5 !text-xs"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {playing ? "Pause" : "Play"}
          </button>

          <button
            type="button"
            onClick={() => onStep(1)}
            aria-label="Step to next recorded sample"
            className="btn-ghost !min-h-[38px] !px-2.5 !py-1.5 !text-[11.5px]"
          >
            <span className="hidden md:inline">Step ahead</span>
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Playback speed"
            className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-0.5"
          >
            <FastForward className="ml-1.5 mr-0.5 h-3 w-3 text-slate-400" />
            {SPEEDS.map((s) => {
              const active = speed === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSpeedChange(s)}
                  aria-pressed={active}
                  className={`min-h-[32px] rounded-lg px-2 py-1 font-mono text-[11px] font-bold transition-colors ${
                    active
                      ? "bg-sky-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  {s}×
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onJumpToAlert}
            className="btn-ghost !min-h-[38px] !border-rose-200 !bg-rose-50 !px-3 !py-1.5 !text-[11.5px] !text-rose-700 hover:!bg-rose-100"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {triggerLabel === "0 Reference" ? "Jump to reference" : "Jump to alert"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default memo(RewindTimeline);
