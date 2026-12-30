"use client";

import React, { memo, useCallback, useMemo, useRef, useState } from "react";
import { Table } from "lucide-react";
import { formatTimeHM, formatTimeHMS } from "@/lib/oracle/engine";
import type {
  OracleEvidenceFocusKind,
  OracleRangeMinutes,
  OracleSeatSnapshot,
  OracleSecondBin,
} from "@/lib/oracle/types";

interface OracleChartsProps {
  snapshot: OracleSeatSnapshot;
  rangeMinutes: OracleRangeMinutes;
  /** Optional shared scrub cursor (relative seconds from sessionStartMs) synced across panels. */
  scrubSec: number | null;
  onScrubSec: (sec: number | null) => void;
  focusedEvidence?: {
    id: string;
    kind: OracleEvidenceFocusKind;
    startSec?: number;
    endSec?: number;
  } | null;
  compact?: boolean;
}

const CHART_W = 640;
const PAD_L = 44;
const PAD_R = 14;
const PLOT_W = CHART_W - PAD_L - PAD_R;

function buildPolylineSegments(
  slots: { sec: number; bin: OracleSecondBin | null }[],
  startSec: number,
  spanSec: number,
  getVal: (b: OracleSecondBin) => number | null,
  maxVal: number,
  topY: number,
  height: number,
): string[] {
  const segments: string[] = [];
  let current: string[] = [];

  for (let i = 0; i < slots.length; i++) {
    const { sec, bin } = slots[i];
    const val = bin ? getVal(bin) : null;
    if (val === null || !Number.isFinite(val)) {
      if (current.length > 0) {
        segments.push(current.join(" "));
        current = [];
      }
      continue;
    }
    const x = PAD_L + ((sec + 0.5 - startSec) / Math.max(1, spanSec)) * PLOT_W;
    const clamped = Math.max(0, Math.min(maxVal, val));
    const y = topY + height - (clamped / maxVal) * height;
    current.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  if (current.length > 0) segments.push(current.join(" "));
  return segments;
}

function buildContiguousRuns(
  slots: { sec: number; active: boolean }[],
): { startSec: number; endSec: number }[] {
  const runs: { startSec: number; endSec: number }[] = [];
  let runStart: number | null = null;
  let lastSec = -1;
  for (const s of slots) {
    if (s.active) {
      if (runStart === null) runStart = s.sec;
      lastSec = s.sec;
    } else if (runStart !== null) {
      runs.push({ startSec: runStart, endSec: lastSec + 1 });
      runStart = null;
    }
  }
  if (runStart !== null) runs.push({ startSec: runStart, endSec: lastSec + 1 });
  return runs;
}

/**
 * Aligned multi-track responsive SVG charts for WatchGuard Oracle.
 * - Shared time axis and synchronized pointer / touch / keyboard cursor
 * - Strictly breaks traces across gaps (NEVER interpolates across missing intervals)
 * - Neutral hatched gap track, dashed reference lines with units, separate phone-guard & gesture tracks
 * - Accessible screen-reader data table included below
 */
function OracleCharts({
  snapshot,
  rangeMinutes,
  scrubSec,
  onScrubSec,
  focusedEvidence,
  compact = false,
}: OracleChartsProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [showTable, setShowTable] = useState(false);

  const rangeSec = rangeMinutes * 60;
  const endSec = Math.max(snapshot.cursorSecIndex, 1);
  // Keep fixed 10m synthetic origin clean at 0 when viewing full range, otherwise trail endSec by rangeSec
  const startSec = snapshot.isSynthetic
    ? Math.max(0, Math.min(endSec - rangeSec, Math.max(0, endSec - rangeSec)))
    : Math.max(snapshot.earliestRetainedSecIndex, endSec - rangeSec);
  const displayEndSec = snapshot.isSynthetic
    ? Math.max(startSec + rangeSec, endSec)
    : Math.max(startSec + Math.min(rangeSec, Math.max(60, endSec - startSec)), endSec);
  const spanSec = Math.max(1, displayEndSec - startSec);

  const binMap = useMemo(() => {
    const m = new Map<number, OracleSecondBin>();
    for (const b of snapshot.bins) m.set(b.secIndex, b);
    return m;
  }, [snapshot.bins]);

  // Dense per-second slot array strictly up to cursorSecIndex (NEVER shows future slots!)
  const observedSlots = useMemo(() => {
    const out: { sec: number; bin: OracleSecondBin | null }[] = [];
    const limit = Math.min(displayEndSec, snapshot.cursorSecIndex);
    for (let s = startSec; s < limit; s++) {
      out.push({ sec: s, bin: binMap.get(s) ?? null });
    }
    return out;
  }, [startSec, displayEndSec, snapshot.cursorSecIndex, binMap]);

  const xForSec = useCallback(
    (s: number) => PAD_L + ((s - startSec) / Math.max(1, spanSec)) * PLOT_W,
    [startSec, spanSec],
  );

  // Track Y geometry (compact vertical density so all 4 synchronized tracks + axis fit cleanly on 1440x900)
  const FACIAL_TOP = 13;
  const FACIAL_H = compact ? 44 : 46;
  const ROLL_TOP = FACIAL_TOP + FACIAL_H + 18;
  const ROLL_H = compact ? 38 : 40;
  const EYES_TOP = ROLL_TOP + ROLL_H + 18;
  const EYES_H = compact ? 26 : 28;
  const TRACK_TOP = EYES_TOP + EYES_H + 18;
  const TRACK_H = 48;
  const AXIS_Y = TRACK_TOP + TRACK_H + 13;
  const TOTAL_H = AXIS_Y + 14;

  const facialSegments = useMemo(
    () =>
      buildPolylineSegments(
        observedSlots,
        startSec,
        spanSec,
        (b) => (b.facialComplete ? b.facialMedian : null),
        60,
        FACIAL_TOP,
        FACIAL_H,
      ),
    [observedSlots, startSec, spanSec, FACIAL_TOP, FACIAL_H],
  );

  const rollSegments = useMemo(
    () =>
      buildPolylineSegments(
        observedSlots,
        startSec,
        spanSec,
        (b) => (b.rollComplete ? b.rollMedian : null),
        35,
        ROLL_TOP,
        ROLL_H,
      ),
    [observedSlots, startSec, spanSec, ROLL_TOP, ROLL_H],
  );

  const gapRuns = useMemo(
    () =>
      buildContiguousRuns(
        observedSlots.map((slot) => ({
          sec: slot.sec,
          active:
            !slot.bin ||
            slot.bin.lowLightExcluded ||
            (!slot.bin.facialComplete && !slot.bin.rollComplete && !slot.bin.eyesComplete),
        })),
      ),
    [observedSlots],
  );

  const phoneGuardRuns = useMemo(
    () =>
      buildContiguousRuns(
        observedSlots.map((slot) => ({
          sec: slot.sec,
          active: Boolean(slot.bin?.phoneGuardActive),
        })),
      ),
    [observedSlots],
  );

  // Minute ticks on shared X axis
  const axisTicks = useMemo(() => {
    const ticks: number[] = [];
    const step = spanSec <= 120 ? 30 : spanSec <= 300 ? 60 : 120;
    const first = Math.ceil(startSec / step) * step;
    for (let s = first; s <= displayEndSec; s += step) {
      ticks.push(s);
    }
    if (ticks[0] !== startSec) ticks.unshift(startSec);
    if (ticks[ticks.length - 1] !== displayEndSec) ticks.push(displayEndSec);
    return ticks;
  }, [startSec, displayEndSec, spanSec]);

  const activeSec =
    scrubSec !== null
      ? Math.max(startSec, Math.min(Math.max(startSec, snapshot.cursorSecIndex - 1), scrubSec))
      : Math.max(startSec, snapshot.cursorSecIndex - 1);
  const activeBin = snapshot.cursorSecIndex > startSec ? binMap.get(activeSec) ?? null : null;

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = svgRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * CHART_W;
      const ratio = Math.max(0, Math.min(1, (svgX - PAD_L) / PLOT_W));
      const sec = Math.floor(startSec + ratio * spanSec);
      const maxInteractive = Math.max(startSec, snapshot.cursorSecIndex - 1);
      onScrubSec(Math.max(startSec, Math.min(maxInteractive, sec)));
    },
    [startSec, spanSec, snapshot.cursorSecIndex, onScrubSec],
  );

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    const maxSec = Math.max(startSec, snapshot.cursorSecIndex - 1);
    const cur = scrubSec ?? maxSec;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onScrubSec(Math.max(startSec, cur - (e.shiftKey ? 15 : 5)));
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onScrubSec(Math.min(maxSec, cur + (e.shiftKey ? 15 : 5)));
    } else if (e.key === "Home") {
      e.preventDefault();
      onScrubSec(startSec);
    } else if (e.key === "End") {
      e.preventDefault();
      onScrubSec(null);
    }
  };

  // Minute-by-minute summary rows for accessible screen-reader table
  const minuteTableRows = useMemo(() => {
    const rows: {
      minuteLabel: string;
      validSec: number;
      facialMed: string;
      rollMed: string;
      closedSec: string;
      gestures: number;
      phoneSec: number;
    }[] = [];
    const firstMin = Math.floor(startSec / 60);
    const lastMin = Math.max(firstMin, Math.ceil(snapshot.cursorSecIndex / 60) - 1);
    for (let m = firstMin; m <= lastMin; m++) {
      const s0 = m * 60;
      const s1 = Math.min(snapshot.cursorSecIndex, (m + 1) * 60);
      if (s1 <= s0) continue;
      const fVals: number[] = [];
      const rVals: number[] = [];
      let closed = 0;
      let valid = 0;
      let phone = 0;
      for (let s = s0; s < s1; s++) {
        const b = binMap.get(s);
        if (!b) continue;
        if (b.facialComplete && b.facialMedian !== null) {
          fVals.push(b.facialMedian);
          valid += 1;
        }
        if (b.rollComplete && b.rollMedian !== null) rVals.push(b.rollMedian);
        if (b.eyesComplete) closed += b.eyesClosedSec;
        if (b.phoneGuardActive) phone += 1;
      }
      const med = (arr: number[]) => {
        if (!arr.length) return "—";
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        const v = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
        return String(Math.round(v * 10) / 10);
      };
      const gCount = snapshot.gesturesInRange.filter(
        (g) => g.onsetSecIndex >= s0 && g.onsetSecIndex < s1,
      ).length;
      rows.push({
        minuteLabel: formatTimeHM(snapshot.sessionStartWallMs + s0 * 1000),
        validSec: valid,
        facialMed: valid >= 45 ? `${med(fVals)} pts` : `Insufficient (${valid}/60 s)`,
        rollMed: rVals.length >= 45 ? `${med(rVals)}°` : `Insufficient (${rVals.length}/60 s)`,
        closedSec: `${closed.toFixed(1)} s`,
        gestures: gCount,
        phoneSec: phone,
      });
    }
    return rows;
  }, [startSec, snapshot.cursorSecIndex, snapshot.sessionStartWallMs, snapshot.gesturesInRange, binMap]);

  const facialRef = snapshot.comparisons.facial.reference;
  const rollRef = snapshot.comparisons.roll.reference;
  const patternId = `oracle-gap-hatch-${snapshot.sessionKey.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <div className="space-y-2">
      {/* Synchronized Cursor Readout Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[10.5px] tabular-nums">
        <div className="flex flex-wrap items-center gap-2.5 text-slate-700">
          <span className="font-bold text-indigo-700">
            {formatTimeHMS(snapshot.sessionStartWallMs + activeSec * 1000)}
          </span>
          <span>
            Facial:{" "}
            <strong className="text-slate-900">
              {activeBin?.facialComplete && activeBin.facialMedian !== null
                ? `${activeBin.facialMedian} pts`
                : activeBin?.lowLightExcluded
                  ? "Low light"
                  : "Gap"}
            </strong>
          </span>
          <span>
            Roll:{" "}
            <strong className="text-slate-900">
              {activeBin?.rollComplete && activeBin.rollMedian !== null
                ? `${activeBin.rollMedian}°`
                : "Gap"}
            </strong>
          </span>
          <span>
            Eyes closed:{" "}
            <strong className="text-slate-900">
              {activeBin?.eyesComplete ? `${activeBin.eyesClosedSec.toFixed(2)} s` : "Gap"}
            </strong>
          </span>
          {activeBin?.phoneGuardActive && (
            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-800">
              Phone guard active
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
              activeBin?.lowLightExcluded
                ? "bg-amber-100 text-amber-800"
                : activeBin?.facialComplete
                  ? "bg-indigo-100 text-indigo-800"
                  : "bg-slate-200 text-slate-600"
            }`}
          >
            {activeBin?.lowLightExcluded
              ? "Low-light excluded"
              : activeBin?.facialComplete
                ? "Valid (4/4 qtr)"
                : activeBin && activeBin.facialPartialCount > 0
                  ? `Partial (${activeBin.facialPartialCount}/4 qtr)`
                  : "Missing / gap"}
          </span>
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
          >
            <Table className="h-3 w-3" />
            {showTable ? "Hide table" : "Data table"}
          </button>
        </div>
      </div>

      {/* Synchronized Multi-Track SVG Chart */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CHART_W} ${TOTAL_H}`}
          role="application"
          tabIndex={0}
          aria-label={`Synchronized biometric trend charts for Seat ${snapshot.seatId}. Use Left and Right arrow keys to scrub time.`}
          onKeyDown={handleKeyDown}
          onPointerMove={(e) => {
            if (e.buttons === 1 || e.pointerType === "mouse") {
              updateFromClientX(e.clientX);
            }
          }}
          onPointerDown={(e) => updateFromClientX(e.clientX)}
          onPointerLeave={() => onScrubSec(null)}
          className="h-auto w-full cursor-crosshair select-none focus:outline-2 focus:outline-indigo-600"
        >
          <defs>
            <pattern
              id={patternId}
              width="6"
              height="6"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <rect width="6" height="6" fill="#F1F5F9" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="#94A3B8" strokeWidth="1.5" opacity="0.55" />
            </pattern>
          </defs>

          {/* Focused evidence window highlight band */}
          {focusedEvidence &&
            focusedEvidence.startSec !== undefined &&
            focusedEvidence.endSec !== undefined && (
              <rect
                x={Math.max(PAD_L, xForSec(focusedEvidence.startSec))}
                y={FACIAL_TOP - 4}
                width={Math.max(
                  4,
                  Math.min(PAD_L + PLOT_W, xForSec(focusedEvidence.endSec)) -
                    Math.max(PAD_L, xForSec(focusedEvidence.startSec)),
                )}
                height={TRACK_TOP + TRACK_H - FACIAL_TOP + 8}
                fill={
                  focusedEvidence.kind === "tracking_gap"
                    ? "rgba(100, 116, 139, 0.14)"
                    : "rgba(79, 70, 229, 0.08)"
                }
                stroke={focusedEvidence.kind === "tracking_gap" ? "#64748B" : "#4F46E5"}
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            )}

          {/* Reference window subtle tint */}
          {facialRef && facialRef.endSecIndex > startSec && (
            <rect
              x={Math.max(PAD_L, xForSec(facialRef.startSecIndex))}
              y={FACIAL_TOP}
              width={Math.max(
                2,
                Math.min(PAD_L + PLOT_W, xForSec(facialRef.endSecIndex)) -
                  Math.max(PAD_L, xForSec(facialRef.startSecIndex)),
              )}
              height={EYES_TOP + EYES_H - FACIAL_TOP}
              fill="rgba(79, 70, 229, 0.04)"
            />
          )}

          {/* Neutral hatched gap bands spanning all metric tracks */}
          {gapRuns.map((run, idx) => {
            const x0 = Math.max(PAD_L, xForSec(run.startSec));
            const x1 = Math.min(PAD_L + PLOT_W, xForSec(run.endSec));
            if (x1 <= x0) return null;
            return (
              <g key={`gap-${idx}`} pointerEvents="none">
                <rect x={x0} y={FACIAL_TOP} width={x1 - x0} height={FACIAL_H} fill={`url(#${patternId})`} />
                <rect x={x0} y={ROLL_TOP} width={x1 - x0} height={ROLL_H} fill={`url(#${patternId})`} />
                <rect x={x0} y={EYES_TOP} width={x1 - x0} height={EYES_H} fill={`url(#${patternId})`} />
                <rect
                  x={x0}
                  y={TRACK_TOP + 34}
                  width={Math.max(2, x1 - x0)}
                  height={12}
                  rx="2"
                  fill={`url(#${patternId})`}
                  stroke="#94A3B8"
                  strokeWidth="0.7"
                />
              </g>
            );
          })}

          {/* TRACK 1: Facial Expression Index (0-60 pts scale) */}
          <text x={PAD_L} y={FACIAL_TOP - 3} fill="#334155" fontSize="9.5" fontWeight="700">
            FACIAL EXPRESSION INDEX (pts)
          </text>
          <rect x={PAD_L} y={FACIAL_TOP} width={PLOT_W} height={FACIAL_H} fill="none" stroke="#E2E8F0" />
          <text x={PAD_L - 4} y={FACIAL_TOP + 8} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            60
          </text>
          <text x={PAD_L - 4} y={FACIAL_TOP + FACIAL_H} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            0
          </text>
          {facialRef && (
            <g>
              <line
                x1={PAD_L}
                x2={PAD_L + PLOT_W}
                y1={FACIAL_TOP + FACIAL_H - (Math.min(60, facialRef.value) / 60) * FACIAL_H}
                y2={FACIAL_TOP + FACIAL_H - (Math.min(60, facialRef.value) / 60) * FACIAL_H}
                stroke="#6366F1"
                strokeDasharray="4 4"
                strokeWidth="1.1"
                opacity="0.7"
              />
              <text
                x={PAD_L + PLOT_W - 2}
                y={FACIAL_TOP + FACIAL_H - (Math.min(60, facialRef.value) / 60) * FACIAL_H - 3}
                textAnchor="end"
                fill="#4F46E5"
                fontSize="8"
                fontFamily="monospace"
                fontWeight="700"
              >
                Ref {facialRef.value} pts
              </text>
            </g>
          )}
          {facialSegments.map((pts, i) => (
            <polyline
              key={`fseg-${i}`}
              points={pts}
              fill="none"
              stroke="#4F46E5"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* TRACK 2: Lateral Head Roll (0-35 deg scale) */}
          <text x={PAD_L} y={ROLL_TOP - 3} fill="#334155" fontSize="9.5" fontWeight="700">
            LATERAL HEAD ROLL (°)
          </text>
          <rect x={PAD_L} y={ROLL_TOP} width={PLOT_W} height={ROLL_H} fill="none" stroke="#E2E8F0" />
          <text x={PAD_L - 4} y={ROLL_TOP + 8} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            35°
          </text>
          <text x={PAD_L - 4} y={ROLL_TOP + ROLL_H} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            0°
          </text>
          {rollRef && (
            <g>
              <line
                x1={PAD_L}
                x2={PAD_L + PLOT_W}
                y1={ROLL_TOP + ROLL_H - (Math.min(35, rollRef.value) / 35) * ROLL_H}
                y2={ROLL_TOP + ROLL_H - (Math.min(35, rollRef.value) / 35) * ROLL_H}
                stroke="#0284C7"
                strokeDasharray="4 4"
                strokeWidth="1.1"
                opacity="0.7"
              />
              <text
                x={PAD_L + PLOT_W - 2}
                y={ROLL_TOP + ROLL_H - (Math.min(35, rollRef.value) / 35) * ROLL_H - 3}
                textAnchor="end"
                fill="#0369A1"
                fontSize="8"
                fontFamily="monospace"
                fontWeight="700"
              >
                Ref {rollRef.value}°
              </text>
            </g>
          )}
          {rollSegments.map((pts, i) => (
            <polyline
              key={`rseg-${i}`}
              points={pts}
              fill="none"
              stroke="#0284C7"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

          {/* TRACK 3: Observed Eye Closure per second (0-1 s/s) */}
          <text x={PAD_L} y={EYES_TOP - 3} fill="#334155" fontSize="9.5" fontWeight="700">
            OBSERVED EYE CLOSURE (s / second)
          </text>
          <rect x={PAD_L} y={EYES_TOP} width={PLOT_W} height={EYES_H} fill="none" stroke="#E2E8F0" />
          <text x={PAD_L - 4} y={EYES_TOP + 8} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            1s
          </text>
          <text x={PAD_L - 4} y={EYES_TOP + EYES_H} textAnchor="end" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
            0s
          </text>
          {observedSlots.map(({ sec, bin }) => {
            if (!bin || !bin.eyesComplete || bin.eyesClosedSec <= 0) return null;
            const x = xForSec(sec);
            const barW = Math.max(1.8, PLOT_W / Math.max(1, spanSec));
            const h = Math.min(1, bin.eyesClosedSec) * EYES_H;
            return (
              <rect
                key={`eye-${sec}`}
                x={x}
                y={EYES_TOP + EYES_H - h}
                width={barW}
                height={h}
                fill="#6366F1"
                opacity="0.85"
              />
            );
          })}

          {/* TRACK 4: Separate Context & Event Lanes (Gestures, Phone Guard, Signal Gaps, Ward Events) */}
          <text x={PAD_L} y={TRACK_TOP - 3} fill="#334155" fontSize="9.5" fontWeight="700">
            GESTURE FLAGS · PHONE GUARD · SIGNAL GAPS
          </text>
          <rect x={PAD_L} y={TRACK_TOP} width={PLOT_W} height={TRACK_H} fill="#FAFAFC" stroke="#E2E8F0" />

          {/* Row A: Gestures */}
          <text x={PAD_L - 4} y={TRACK_TOP + 12} textAnchor="end" fill="#64748B" fontSize="8" fontFamily="monospace">
            GEST
          </text>
          <line x1={PAD_L} x2={PAD_L + PLOT_W} y1={TRACK_TOP + 9} y2={TRACK_TOP + 9} stroke="#E2E8F0" strokeDasharray="2 3" />
          {snapshot.gesturesInRange.map((g) => {
            const cx = xForSec(g.onsetSecIndex + 0.5);
            const cy = TRACK_TOP + 9;
            const isHighlighted = focusedEvidence?.kind === "gestures";
            return (
              <g key={g.id}>
                <polygon
                  points={`${cx},${cy - 5} ${cx + 5},${cy} ${cx},${cy + 5} ${cx - 5},${cy}`}
                  fill={isHighlighted ? "#4338CA" : "#4F46E5"}
                  stroke="#FFFFFF"
                  strokeWidth="1"
                />
                <title>
                  {`Gesture (${g.zones.join("+") || "upper-body"}) at ${formatTimeHMS(snapshot.sessionStartWallMs + g.onsetMs)}`}
                </title>
              </g>
            );
          })}

          {/* Row B: Phone-lookdown guard */}
          <text x={PAD_L - 4} y={TRACK_TOP + 28} textAnchor="end" fill="#64748B" fontSize="8" fontFamily="monospace">
            PHONE
          </text>
          {phoneGuardRuns.map((run, idx) => {
            const x0 = Math.max(PAD_L, xForSec(run.startSec));
            const x1 = Math.min(PAD_L + PLOT_W, xForSec(run.endSec));
            return (
              <rect
                key={`pg-${idx}`}
                x={x0}
                y={TRACK_TOP + 20}
                width={Math.max(3, x1 - x0)}
                height={10}
                rx="2"
                fill="#0EA5E9"
                opacity="0.75"
              />
            );
          })}

          {/* Row C: Gaps */}
          <text x={PAD_L - 4} y={TRACK_TOP + 43} textAnchor="end" fill="#64748B" fontSize="8" fontFamily="monospace">
            GAP
          </text>

          {/* Read-only accepted clinical event ticks on top border of Track 4 */}
          {snapshot.clinicalEventsInRange.map((ev) => {
            const cx = xForSec(ev.secIndex);
            return (
              <g key={ev.id}>
                <circle cx={cx} cy={TRACK_TOP} r="3.5" fill="#0F172A" stroke="#FFFFFF" strokeWidth="1" />
                <title>{`${ev.label} (${ev.eventId})`}</title>
              </g>
            );
          })}

          {/* Shared Time Axis */}
          {axisTicks.map((s) => {
            const x = xForSec(s);
            return (
              <g key={`tick-${s}`}>
                <line x1={x} x2={x} y1={TRACK_TOP + TRACK_H} y2={TRACK_TOP + TRACK_H + 4} stroke="#94A3B8" />
                <text
                  x={x}
                  y={AXIS_Y}
                  textAnchor={s === startSec ? "start" : s === displayEndSec ? "end" : "middle"}
                  fill="#64748B"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {formatTimeHM(snapshot.sessionStartWallMs + s * 1000)}
                </text>
              </g>
            );
          })}

          {/* Synchronized Vertical Cursor */}
          {snapshot.cursorSecIndex > startSec && (
            <line
              x1={xForSec(activeSec + 0.5)}
              x2={xForSec(activeSec + 0.5)}
              y1={FACIAL_TOP - 2}
              y2={TRACK_TOP + TRACK_H + 2}
              stroke="#4F46E5"
              strokeWidth="1.5"
              strokeDasharray="3 2"
              pointerEvents="none"
            />
          )}
        </svg>
      </div>

      {/* Accessible Minute-by-Minute Evidence Table */}
      {showTable && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left font-mono text-[10.5px] tabular-nums">
            <thead className="border-b border-slate-200 bg-slate-50 text-[9.5px] uppercase text-slate-500">
              <tr>
                <th className="px-2.5 py-1.5">Minute</th>
                <th className="px-2.5 py-1.5">Valid</th>
                <th className="px-2.5 py-1.5">Facial median</th>
                <th className="px-2.5 py-1.5">Roll median</th>
                <th className="px-2.5 py-1.5">Eyes closed</th>
                <th className="px-2.5 py-1.5">Gestures</th>
                <th className="px-2.5 py-1.5">Phone guard</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {minuteTableRows.map((row) => (
                <tr key={row.minuteLabel}>
                  <td className="px-2.5 py-1 font-bold text-slate-900">{row.minuteLabel}</td>
                  <td className="px-2.5 py-1">{row.validSec}/60 s</td>
                  <td className="px-2.5 py-1">{row.facialMed}</td>
                  <td className="px-2.5 py-1">{row.rollMed}</td>
                  <td className="px-2.5 py-1">{row.closedSec}</td>
                  <td className="px-2.5 py-1">{row.gestures}</td>
                  <td className="px-2.5 py-1">{row.phoneSec > 0 ? `${row.phoneSec} s` : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default memo(OracleCharts);
